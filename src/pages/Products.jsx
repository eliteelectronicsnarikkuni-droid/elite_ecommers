import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useLocation, Link } from 'react-router-dom';
import { getProducts, getCachedProducts } from '../services/productService';
import ProductCard from '../components/ProductCard';
import { Filter, X, RotateCcw } from 'lucide-react';

const PRICE_RANGES = [
  { id: 'all', label: 'All Prices' },
  { id: 'under-500', label: 'Under ₹500' },
  { id: '500-1000', label: '₹500 - ₹1,000' },
  { id: '1000-2500', label: '₹1,000 - ₹2,500' },
  { id: 'above-2500', label: 'Above ₹2,500' }
];

const SORT_OPTIONS = [
  { id: 'featured', label: 'Featured / Popular' },
  { id: 'price-low', label: 'Price: Low to High' },
  { id: 'price-high', label: 'Price: High to Low' },
  { id: 'discount', label: 'Biggest Discount (% OFF)' },
  { id: 'newest', label: 'Newest Arrivals' }
];

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const query = searchParams.get('q') || '';
  const relatedId = searchParams.get('related') || '';

  // Synchronously initialize from cache for 0ms render
  const cachedInitial = getCachedProducts({ includeHidden: false });
  const [products, setProducts] = useState(() => cachedInitial || []);
  const [loading, setLoading] = useState(() => !cachedInitial || cachedInitial.length === 0);
  const [error, setError] = useState(null);

  // Find target related product if navigating from a search suggestion
  const targetRelatedProduct = useMemo(() => {
    if (!relatedId) return null;
    return products.find(p => p.id === relatedId) || null;
  }, [products, relatedId]);

  // Filter & Sort States (Original Amazon-style layout)
  const [selectedPriceRange, setSelectedPriceRange] = useState('all');
  const [selectedSort, setSelectedSort] = useState('featured');
  const [customMinPrice, setCustomMinPrice] = useState('');
  const [customMaxPrice, setCustomMaxPrice] = useState('');
  const [appliedCustomPrice, setAppliedCustomPrice] = useState({ min: '', max: '' });
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  // Prevent background scroll when mobile filter drawer is open
  useEffect(() => {
    if (isMobileFilterOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileFilterOpen]);

  // Smooth scroll to unseen products if navigated from Home "See More Products"
  useEffect(() => {
    const isMoreNav = location.hash === '#more-products' || location.state?.scrollToUnseen;
    if (!isMoreNav) return;

    let attempts = 0;
    const maxAttempts = 20;

    const performScroll = () => {
      const targetEl = 
        document.getElementById('more-products') || 
        (location.state?.targetId ? document.getElementById(`product-${location.state.targetId}`) : null) ||
        document.getElementById('last-home-product');

      if (targetEl) {
        const navOffset = 90;
        const rect = targetEl.getBoundingClientRect();
        const absoluteTop = window.pageYOffset + rect.top;
        window.scrollTo({
          top: Math.max(0, absoluteTop - navOffset),
          behavior: 'smooth'
        });
        return true;
      }

      attempts++;
      if (attempts < maxAttempts) {
        setTimeout(performScroll, 50);
      }
      return false;
    };

    const timer = setTimeout(performScroll, 60);
    return () => clearTimeout(timer);
  }, [location.hash, location.state, products.length]);

  // Fetch latest products
  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      if (!products || products.length === 0) {
        setLoading(true);
      }
      setError(null);
      try {
        const result = await getProducts({ forceRefresh: true, includeHidden: false });
        if (isMounted) {
          setProducts(result.products || []);
          if (result.error && (!result.products || result.products.length === 0)) {
            setError(result.error);
          }
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Failed to load products');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    load();
    return () => { isMounted = false; };
  }, []);

  const handleSelectPresetPrice = (rangeId) => {
    setSelectedPriceRange(rangeId);
    setCustomMinPrice('');
    setCustomMaxPrice('');
    setAppliedCustomPrice({ min: '', max: '' });
  };

  const handleApplyCustomPrice = (e) => {
    if (e) e.preventDefault();
    const minVal = customMinPrice.trim();
    const maxVal = customMaxPrice.trim();
    if (!minVal && !maxVal) {
      setSelectedPriceRange('all');
      setAppliedCustomPrice({ min: '', max: '' });
      return;
    }
    const numMin = minVal !== '' ? parseFloat(minVal) : null;
    const numMax = maxVal !== '' ? parseFloat(maxVal) : null;
    if (numMin !== null && numMax !== null && numMin > numMax) {
      setAppliedCustomPrice({ min: String(numMax), max: String(numMin) });
      setCustomMinPrice(String(numMax));
      setCustomMaxPrice(String(numMin));
    } else {
      setAppliedCustomPrice({ min: minVal, max: maxVal });
    }
    setSelectedPriceRange('custom');
  };

  const handleClearAllFilters = () => {
    setSelectedPriceRange('all');
    setSelectedSort('featured');
    setCustomMinPrice('');
    setCustomMaxPrice('');
    setAppliedCustomPrice({ min: '', max: '' });
    if (query || relatedId) {
      const newParams = new URLSearchParams(searchParams);
      newParams.delete('q');
      newParams.delete('related');
      setSearchParams(newParams);
    }
    setIsMobileFilterOpen(false);
  };

  // Filtered and sorted products
  const filteredProducts = useMemo(() => {
    const queryClean = query.trim().toLowerCase();
    const relatedCategory = targetRelatedProduct?.category?.trim().toLowerCase() || '';

    return products
      .filter((product) => {
        // Exclude hidden products
        if (product.isHidden === true || product.is_hidden === true) return false;
        if (Array.isArray(product.features) && product.features.some(f => typeof f === 'string' && f.startsWith('__hidden__:'))) {
          return false;
        }

        // 1. Text & Related Match
        let matchesQuery = true;
        if (targetRelatedProduct) {
          const isSameProduct = product.id === targetRelatedProduct.id;
          const isSameCategory = Boolean(relatedCategory && product.category && product.category.trim().toLowerCase() === relatedCategory);
          const matchesText = Boolean(queryClean && (
            (product.name && product.name.toLowerCase().includes(queryClean)) ||
            (product.description && product.description.toLowerCase().includes(queryClean)) ||
            (product.category && product.category.toLowerCase().includes(queryClean))
          ));
          matchesQuery = isSameProduct || isSameCategory || matchesText;
        } else if (queryClean) {
          matchesQuery = Boolean(
            (product.name && product.name.toLowerCase().includes(queryClean)) ||
            (product.description && product.description.toLowerCase().includes(queryClean)) ||
            (product.category && product.category.toLowerCase().includes(queryClean))
          );
        }

        // 2. Price Filter Match
        let matchesPrice = true;
        const price = Number(product.price || 0);
        if (selectedPriceRange === 'custom') {
          const min = appliedCustomPrice.min !== '' ? parseFloat(appliedCustomPrice.min) : null;
          const max = appliedCustomPrice.max !== '' ? parseFloat(appliedCustomPrice.max) : null;
          if (min !== null && price < min) matchesPrice = false;
          if (max !== null && price > max) matchesPrice = false;
        } else if (selectedPriceRange === 'under-500') {
          matchesPrice = price < 500;
        } else if (selectedPriceRange === '500-1000') {
          matchesPrice = price >= 500 && price <= 1000;
        } else if (selectedPriceRange === '1000-2500') {
          matchesPrice = price > 1000 && price <= 2500;
        } else if (selectedPriceRange === 'above-2500') {
          matchesPrice = price > 2500;
        }

        return matchesQuery && matchesPrice;
      })
      .sort((a, b) => {
        // When related product specified, always sort clicked product to position #1 if featured
        if (targetRelatedProduct && selectedSort === 'featured') {
          if (a.id === targetRelatedProduct.id) return -1;
          if (b.id === targetRelatedProduct.id) return 1;
        }

        if (selectedSort === 'price-low') {
          return Number(a.price || 0) - Number(b.price || 0);
        }
        if (selectedSort === 'price-high') {
          return Number(b.price || 0) - Number(a.price || 0);
        }
        if (selectedSort === 'discount') {
          return (Number(b.discountPercentage) || 0) - (Number(a.discountPercentage) || 0);
        }
        if (selectedSort === 'newest') {
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        }

        // Default Featured: Keyword relevance
        if (queryClean) {
          const aName = (a.name || '').toLowerCase();
          const bName = (b.name || '').toLowerCase();
          const aStarts = aName.startsWith(queryClean);
          const bStarts = bName.startsWith(queryClean);
          if (aStarts && !bStarts) return -1;
          if (!aStarts && bStarts) return 1;

          const aIn = aName.includes(queryClean);
          const bIn = bName.includes(queryClean);
          if (aIn && !bIn) return -1;
          if (!aIn && bIn) return 1;
        }

        return 0;
      });
  }, [products, query, targetRelatedProduct, selectedPriceRange, selectedSort, appliedCustomPrice]);

  const activeFiltersCount = 
    (selectedPriceRange !== 'all' ? 1 : 0) +
    (selectedSort !== 'featured' ? 1 : 0) +
    (query || relatedId ? 1 : 0);

  return (
    <div className="products-page-container">
      {/* BREADCRUMB NAVIGATION */}
      <div className="products-breadcrumb-bar">
        <div className="products-breadcrumb-inner">
          <Link to="/" className="breadcrumb-link">Home</Link>
          <span className="breadcrumb-separator">/</span>
          <span className="breadcrumb-current">
            {targetRelatedProduct
              ? `Related: ${targetRelatedProduct.category || query}`
              : query ? `Search: "${query}"` : 'All Products'}
          </span>
        </div>
      </div>

      {/* PAGE HEADING */}
      <div className="shop-all-products-header" style={{ marginBottom: '1.25rem' }}>
        <h1 className="shop-all-title">
          {targetRelatedProduct
            ? `Related Products: ${targetRelatedProduct.category || query}`
            : query ? `Results for "${query}"` : 'All Products'}
        </h1>
      </div>

      {/* ORIGINAL AMAZON-STYLE FILTER & CATALOG LAYOUT */}
      <div className="search-page-layout">
        {/* DESKTOP FILTER SIDEBAR (Visible on desktop > 1024px) */}
        {!loading && (
          <aside className="desktop-amazon-filter-sidebar" aria-label="Filters">
            <div className="filter-sidebar-header">
              <div className="filter-sidebar-title">
                <Filter size={16} className="sidebar-filter-icon" />
                <span>Filters</span>
              </div>
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  className="filter-sidebar-clear-btn"
                  onClick={handleClearAllFilters}
                  title="Clear all active filters"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Price Section */}
            <div className="filter-sidebar-section">
              <h4 className="filter-sidebar-heading">Price</h4>
              <ul className="filter-sidebar-list">
                {PRICE_RANGES.map((range) => {
                  const isSelected = selectedPriceRange === range.id;
                  return (
                    <li key={range.id}>
                      <button
                        type="button"
                        className={`filter-sidebar-item-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleSelectPresetPrice(range.id)}
                      >
                        <span className={`filter-sidebar-radio ${isSelected ? 'checked' : ''}`}></span>
                        <span className="filter-sidebar-label">{range.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Amazon-style Custom Price Range: [ ₹ Min ] to [ ₹ Max ] [ Go ] */}
              <form className="amazon-custom-price-form" onSubmit={handleApplyCustomPrice}>
                <div className="custom-price-inputs-row">
                  <div className="custom-price-field">
                    <span className="custom-price-currency">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Min"
                      value={customMinPrice}
                      onChange={(e) => setCustomMinPrice(e.target.value)}
                      className="custom-price-input"
                      aria-label="Minimum price"
                    />
                  </div>
                  <span className="custom-price-separator">to</span>
                  <div className="custom-price-field">
                    <span className="custom-price-currency">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Max"
                      value={customMaxPrice}
                      onChange={(e) => setCustomMaxPrice(e.target.value)}
                      className="custom-price-input"
                      aria-label="Maximum price"
                    />
                  </div>
                  <button 
                    type="submit" 
                    className="custom-price-go-btn"
                    title="Go"
                  >
                    Go
                  </button>
                </div>
              </form>
            </div>

            {/* Sort By Section */}
            <div className="filter-sidebar-section">
              <h4 className="filter-sidebar-heading">Sort By</h4>
              <ul className="filter-sidebar-list">
                {SORT_OPTIONS.map((opt) => {
                  const isSelected = selectedSort === opt.id;
                  return (
                    <li key={opt.id}>
                      <button
                        type="button"
                        className={`filter-sidebar-item-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => setSelectedSort(opt.id)}
                      >
                        <span className={`filter-sidebar-radio ${isSelected ? 'checked' : ''}`}></span>
                        <span className="filter-sidebar-label">{opt.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Amazon Delivery Perk */}
            <div className="filter-sidebar-section">
              <h4 className="filter-sidebar-heading">Delivery</h4>
              <div className="filter-sidebar-delivery-perk">
                <span className="delivery-check-mark">✓</span>
                <span className="delivery-perk-text">Eligible for <strong>FREE Delivery</strong></span>
              </div>
            </div>
          </aside>
        )}

        {/* MAIN PRODUCTS COLUMN */}
        <div className="search-layout-main">
          {/* MOBILE & TABLET COMPACT CONTROLS BAR (Hidden on Desktop) */}
          {!loading && (
            <div className="mobile-search-controls-bar">
              <span className="products-count-label">
                Found <strong>{filteredProducts.length}</strong> product{filteredProducts.length === 1 ? '' : 's'}
              </span>

              <button
                type="button"
                className={`mobile-filter-trigger-btn ${activeFiltersCount > 0 ? 'active' : ''}`}
                onClick={() => setIsMobileFilterOpen(true)}
                aria-label="Open filter options"
              >
                <Filter size={15} />
                <span>Filter</span>
                {activeFiltersCount > 0 && (
                  <span className="mobile-filter-count-badge">{activeFiltersCount}</span>
                )}
              </button>
            </div>
          )}

          {/* MOBILE / TABLET SLIDE-IN FILTER SIDEBAR DRAWER */}
          <div className={`mobile-filter-drawer-container ${isMobileFilterOpen ? 'open' : ''}`}>
            <div 
              className="mobile-filter-backdrop" 
              onClick={() => setIsMobileFilterOpen(false)}
              aria-hidden="true"
            />
            <div className="mobile-filter-sheet" role="dialog" aria-modal="true" aria-label="Filters">
              <div className="mobile-filter-header">
                <div className="mobile-filter-header-left">
                  <Filter size={17} className="sidebar-filter-icon" />
                  <h3>Filters</h3>
                </div>
                <div className="mobile-filter-header-right">
                  {activeFiltersCount > 0 && (
                    <button 
                      type="button" 
                      className="filter-sidebar-clear-btn mobile-drawer-clear-btn" 
                      onClick={handleClearAllFilters}
                      title="Clear all active filters"
                    >
                      Clear all
                    </button>
                  )}
                  <button 
                    type="button" 
                    className="mobile-filter-close-btn" 
                    onClick={() => setIsMobileFilterOpen(false)}
                    aria-label="Close filters"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="mobile-filter-body">
                {/* Price Section */}
                <div className="filter-sidebar-section">
                  <h4 className="filter-sidebar-heading">Price</h4>
                  <ul className="filter-sidebar-list">
                    {PRICE_RANGES.map((range) => {
                      const isSelected = selectedPriceRange === range.id;
                      return (
                        <li key={range.id}>
                          <button
                            type="button"
                            className={`filter-sidebar-item-btn ${isSelected ? 'selected' : ''}`}
                            onClick={() => handleSelectPresetPrice(range.id)}
                          >
                            <span className={`filter-sidebar-radio ${isSelected ? 'checked' : ''}`}></span>
                            <span className="filter-sidebar-label">{range.label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Custom Price Range */}
                  <form className="amazon-custom-price-form" onSubmit={handleApplyCustomPrice}>
                    <div className="custom-price-inputs-row">
                      <div className="custom-price-field">
                        <span className="custom-price-currency">₹</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          placeholder="Min"
                          value={customMinPrice}
                          onChange={(e) => setCustomMinPrice(e.target.value)}
                          className="custom-price-input"
                          aria-label="Minimum price"
                        />
                      </div>
                      <span className="custom-price-separator">to</span>
                      <div className="custom-price-field">
                        <span className="custom-price-currency">₹</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          placeholder="Max"
                          value={customMaxPrice}
                          onChange={(e) => setCustomMaxPrice(e.target.value)}
                          className="custom-price-input"
                          aria-label="Maximum price"
                        />
                      </div>
                      <button type="submit" className="custom-price-go-btn" title="Go">
                        Go
                      </button>
                    </div>
                  </form>
                </div>

                {/* Sort By Section */}
                <div className="filter-sidebar-section">
                  <h4 className="filter-sidebar-heading">Sort By</h4>
                  <ul className="filter-sidebar-list">
                    {SORT_OPTIONS.map((opt) => {
                      const isSelected = selectedSort === opt.id;
                      return (
                        <li key={opt.id}>
                          <button
                            type="button"
                            className={`filter-sidebar-item-btn ${isSelected ? 'selected' : ''}`}
                            onClick={() => setSelectedSort(opt.id)}
                          >
                            <span className={`filter-sidebar-radio ${isSelected ? 'checked' : ''}`}></span>
                            <span className="filter-sidebar-label">{opt.label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Delivery Perk */}
                <div className="filter-sidebar-section">
                  <h4 className="filter-sidebar-heading">Delivery</h4>
                  <div className="filter-sidebar-delivery-perk">
                    <span className="delivery-check-mark">✓</span>
                    <span className="delivery-perk-text">Eligible for <strong>FREE Delivery</strong></span>
                  </div>
                </div>
              </div>

              <div className="mobile-filter-footer">
                <button 
                  type="button" 
                  className="mobile-filter-apply-btn"
                  onClick={() => setIsMobileFilterOpen(false)}
                >
                  View {filteredProducts.length} Results
                </button>
              </div>
            </div>
          </div>

          {/* DESKTOP RESULTS TOPBAR (Found X products + Active search chip) */}
          {!loading && (
            <div className="desktop-search-results-topbar">
              <span className="products-count-label">
                Found <strong>{filteredProducts.length}</strong> product{filteredProducts.length === 1 ? '' : 's'}
              </span>
              {(query || relatedId) && (
                <div className="desktop-search-active-chips">
                  <span className="filter-chip">
                    {targetRelatedProduct ? `Related: ${targetRelatedProduct.category || query}` : `Search: "${query}"`}
                    <button 
                      type="button" 
                      onClick={() => {
                        const newParams = new URLSearchParams(searchParams);
                        newParams.delete('q');
                        newParams.delete('related');
                        setSearchParams(newParams);
                      }}
                      aria-label="Clear filter"
                    >
                      <X size={12} />
                    </button>
                  </span>
                </div>
              )}
            </div>
          )}

          {/* PRODUCTS GRID (2 cards per row on mobile, responsive grid on desktop) */}
          {loading ? (
            <div className="products-grid homepage-products-grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton-product-card">
                  <div className="skeleton-thumb shimmer"></div>
                  <div className="skeleton-body">
                    <div className="skeleton-line shimmer skeleton-cat"></div>
                    <div className="skeleton-line shimmer skeleton-title"></div>
                    <div className="skeleton-line shimmer skeleton-price"></div>
                    <div className="skeleton-btn shimmer"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="no-results" style={{ textAlign: 'center', padding: '4rem' }}>
              <h3>Failed to load products</h3>
              <p style={{ color: 'var(--color-text-light)', marginTop: '0.5rem' }}>{error}</p>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="products-grid homepage-products-grid">
              {filteredProducts.map((product, index) => {
                const cardId = index === 16 
                  ? 'more-products' 
                  : (index === 15 ? 'last-home-product' : `product-${product.id}`);

                return (
                  <ProductCard 
                    key={product.id} 
                    product={product} 
                    layout="grid" 
                    id={cardId}
                  />
                );
              })}
            </div>
          ) : (
            <div className="filter-empty-state">
              <div className="empty-filter-icon-circle">
                <Filter size={32} />
              </div>
              <h3>No products found</h3>
              <p>No products match your search or filter selection.</p>
              <button
                type="button"
                className="clear-all-empty-btn"
                onClick={handleClearAllFilters}
              >
                <RotateCcw size={15} /> Reset Filters
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Products;
