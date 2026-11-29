import { useState, useEffect, useMemo, useLayoutEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { getProducts, getCachedProducts } from '../services/productService';
import ProductCard from '../components/ProductCard';
import { 
  ArrowUpDown, 
  IndianRupee, 
  X, 
  RotateCcw, 
  Filter, 
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Search,
  Check,
  Package,
  SlidersHorizontal
} from 'lucide-react';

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

const DEFAULT_CATEGORIES = [
  'All',
  'Speakers & Audio',
  'LED Lights',
  'Soldering & Tools',
  'Multimeters & Testers',
  'Torches & Flashlights',
  'Electronic Components',
  'Power Banks & Chargers',
  'Accessories'
];

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const query = searchParams.get('q') || '';
  const initialCategory = searchParams.get('category') || 'All';

  // Synchronously initialize from cache for 0ms render
  const cachedInitial = getCachedProducts({ includeHidden: false });
  const [products, setProducts] = useState(() => cachedInitial || []);
  const [loading, setLoading] = useState(() => !cachedInitial || cachedInitial.length === 0);
  const [error, setError] = useState(null);

  // In-page search input state
  const [searchInput, setSearchInput] = useState(query);

  // Filter & Sort States
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedPriceRange, setSelectedPriceRange] = useState('all');
  const [selectedSort, setSelectedSort] = useState('featured');
  const [customMinPrice, setCustomMinPrice] = useState('');
  const [customMaxPrice, setCustomMaxPrice] = useState('');
  const [appliedCustomPrice, setAppliedCustomPrice] = useState({ min: '', max: '' });
  const [inStockOnly, setInStockOnly] = useState(false);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  // Sync search input if query param changes externally
  useEffect(() => {
    setSearchInput(query);
  }, [query]);

  // Sync category param if changes externally
  useEffect(() => {
    if (searchParams.get('category')) {
      setSelectedCategory(searchParams.get('category'));
    }
  }, [searchParams]);

  // Lock background scroll when mobile filter drawer is open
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

  // Compute available categories from products
  const categoriesList = useMemo(() => {
    const set = new Set();
    DEFAULT_CATEGORIES.forEach(c => set.add(c));
    (products || []).forEach(p => {
      if (p.category && typeof p.category === 'string') {
        set.add(p.category.trim());
      }
    });
    return Array.from(set);
  }, [products]);

  // Handle Search Input submit
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const clean = searchInput.trim();
    const newParams = new URLSearchParams(searchParams);
    if (clean) {
      newParams.set('q', clean);
    } else {
      newParams.delete('q');
    }
    setSearchParams(newParams);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    const newParams = new URLSearchParams(searchParams);
    newParams.delete('q');
    setSearchParams(newParams);
  };

  const handleSelectCategory = (cat) => {
    setSelectedCategory(cat);
    const newParams = new URLSearchParams(searchParams);
    if (cat && cat !== 'All') {
      newParams.set('category', cat);
    } else {
      newParams.delete('category');
    }
    setSearchParams(newParams);
  };

  const handleSelectPresetPrice = (rangeId) => {
    setSelectedPriceRange(rangeId);
    setCustomMinPrice('');
    setCustomMaxPrice('');
    setAppliedCustomPrice({ min: '', max: '' });
  };

  const handleApplyCustomPrice = (e) => {
    e.preventDefault();
    if (customMinPrice !== '' || customMaxPrice !== '') {
      setAppliedCustomPrice({ min: customMinPrice, max: customMaxPrice });
    } else {
      setAppliedCustomPrice({ min: '', max: '' });
    }
    setSelectedPriceRange('custom');
  };

  const handleClearAllFilters = () => {
    setSelectedCategory('All');
    setSelectedPriceRange('all');
    setSelectedSort('featured');
    setCustomMinPrice('');
    setCustomMaxPrice('');
    setAppliedCustomPrice({ min: '', max: '' });
    setInStockOnly(false);
    setSearchInput('');
    setSearchParams({});
    setIsMobileFilterOpen(false);
  };

  // Filtered and sorted products
  const filteredProducts = useMemo(() => {
    const queryClean = query.trim().toLowerCase();

    return products
      .filter((product) => {
        // Exclude hidden products
        if (product.isHidden === true || product.is_hidden === true) return false;
        if (Array.isArray(product.features) && product.features.some(f => typeof f === 'string' && f.startsWith('__hidden__:'))) {
          return false;
        }

        // 1. Text Search Match
        const matchesQuery = !queryClean || (
          (product.name && product.name.toLowerCase().includes(queryClean)) ||
          (product.description && product.description.toLowerCase().includes(queryClean)) ||
          (product.category && product.category.toLowerCase().includes(queryClean))
        );

        // 2. Category Match
        const matchesCategory = selectedCategory === 'All' || (
          product.category && product.category.toLowerCase() === selectedCategory.toLowerCase()
        );

        // 3. Price Filter Match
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

        // 4. In Stock Filter
        let matchesStock = true;
        if (inStockOnly) {
          matchesStock = product.stock === undefined || Number(product.stock) > 0;
        }

        return matchesQuery && matchesCategory && matchesPrice && matchesStock;
      })
      .sort((a, b) => {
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

        // Default Featured: Flipkart-style name relevance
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
  }, [products, query, selectedCategory, selectedPriceRange, selectedSort, appliedCustomPrice, inStockOnly]);

  const activeFiltersCount = (selectedCategory !== 'All' ? 1 : 0) +
    (selectedPriceRange !== 'all' ? 1 : 0) +
    (selectedSort !== 'featured' ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (query ? 1 : 0);

  return (
    <div className="products-page-container">
      {/* BREADCRUMB NAVIGATION */}
      <div className="products-breadcrumb-bar">
        <div className="products-breadcrumb-inner">
          <Link to="/" className="breadcrumb-link">Home</Link>
          <span className="breadcrumb-separator">/</span>
          <span className="breadcrumb-current">
            {query ? `Search: "${query}"` : selectedCategory !== 'All' ? selectedCategory : 'All Products'}
          </span>
        </div>
      </div>

      {/* CATALOG HEADER & IN-PAGE SEARCH */}
      <section className="products-page-header-section">
        <div className="products-header-top-row">
          <div>
            <h1 className="products-page-title">
              {query ? `Results for "${query}"` : selectedCategory !== 'All' ? selectedCategory : 'All Products'}
            </h1>
            <p className="products-page-sub">
              Browse our complete catalog of electronics, components, tools, and accessories ({filteredProducts.length} items)
            </p>
          </div>

          {/* IN-PAGE SEARCH BAR */}
          <form onSubmit={handleSearchSubmit} className="catalog-search-form">
            <Search size={18} className="catalog-search-icon" />
            <input
              type="text"
              placeholder="Search in all products..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="catalog-search-input"
            />
            {searchInput && (
              <button 
                type="button" 
                onClick={handleClearSearch} 
                className="catalog-search-clear-btn"
                title="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </form>
        </div>

        {/* HORIZONTALLY SCROLLABLE CATEGORY PILLS */}
        <div className="catalog-category-pills-bar">
          {categoriesList.map((cat) => {
            const isActive = selectedCategory.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                className={`catalog-cat-pill ${isActive ? 'active' : ''}`}
                onClick={() => handleSelectCategory(cat)}
              >
                <span>{cat}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* MAIN CATALOG AREA WITH FILTERS & GRID */}
      <div className="catalog-layout-wrapper">
        {/* DESKTOP FILTER SIDEBAR */}
        <aside className="catalog-desktop-filter-sidebar" aria-label="Product Filters">
          <div className="filter-sidebar-header">
            <div className="filter-sidebar-title">
              <SlidersHorizontal size={16} className="sidebar-filter-icon" />
              <span>Filter & Sort</span>
            </div>
            {activeFiltersCount > 0 && (
              <button
                type="button"
                className="filter-sidebar-clear-btn"
                onClick={handleClearAllFilters}
                title="Clear all filters"
              >
                Clear all
              </button>
            )}
          </div>

          {/* In Stock Only Filter */}
          <div className="filter-sidebar-section">
            <label className="filter-sidebar-checkbox-label">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="filter-sidebar-checkbox"
              />
              <span>In Stock Only</span>
            </label>
          </div>

          {/* Price Range Filter */}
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

            {/* Custom Price Range: [ ₹ Min ] to [ ₹ Max ] [ Go ] */}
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
                <button type="submit" className="custom-price-go-btn" title="Apply custom price">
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
        </aside>

        {/* PRODUCTS MAIN CONTENT AREA */}
        <main className="catalog-products-main">
          {/* TOP CONTROLS BAR: Mobile Filter Trigger & Results Summary */}
          <div className="catalog-results-topbar">
            <span className="catalog-count-text">
              Showing <strong>{filteredProducts.length}</strong> product{filteredProducts.length === 1 ? '' : 's'}
            </span>

            {/* Mobile Filter Button */}
            <button
              type="button"
              className="catalog-mobile-filter-trigger"
              onClick={() => setIsMobileFilterOpen(true)}
            >
              <SlidersHorizontal size={15} />
              <span>Filters & Sort</span>
              {activeFiltersCount > 0 && (
                <span className="mobile-filter-badge">{activeFiltersCount}</span>
              )}
            </button>
          </div>

          {/* ACTIVE FILTER PILLS */}
          {activeFiltersCount > 0 && (
            <div className="catalog-active-filter-chips">
              {query && (
                <span className="filter-chip">
                  Search: "{query}"
                  <button type="button" onClick={handleClearSearch}><X size={12} /></button>
                </span>
              )}
              {selectedCategory !== 'All' && (
                <span className="filter-chip">
                  Category: {selectedCategory}
                  <button type="button" onClick={() => handleSelectCategory('All')}><X size={12} /></button>
                </span>
              )}
              {selectedPriceRange !== 'all' && (
                <span className="filter-chip">
                  Price: {PRICE_RANGES.find(r => r.id === selectedPriceRange)?.label || `${appliedCustomPrice.min || '0'} - ${appliedCustomPrice.max || '∞'}`}
                  <button type="button" onClick={() => handleSelectPresetPrice('all')}><X size={12} /></button>
                </span>
              )}
              {inStockOnly && (
                <span className="filter-chip">
                  In Stock Only
                  <button type="button" onClick={() => setInStockOnly(false)}><X size={12} /></button>
                </span>
              )}
              <button 
                type="button" 
                className="clear-all-chips-btn"
                onClick={handleClearAllFilters}
              >
                Clear all
              </button>
            </div>
          )}

          {/* PRODUCTS GRID (2 cards per row on mobile, 3-4 on desktop) */}
          {loading ? (
            <div className="products-grid catalog-grid">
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
            <div className="catalog-error-box">
              <h3>Failed to load products</h3>
              <p>{error}</p>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="products-grid catalog-grid">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} layout="grid" />
              ))}
            </div>
          ) : (
            <div className="filter-empty-state">
              <div className="empty-filter-icon-circle">
                <Package size={34} />
              </div>
              <h3>No products found</h3>
              <p>No products match your active search or filter selection.</p>
              <button 
                type="button" 
                className="clear-all-empty-btn" 
                onClick={handleClearAllFilters}
              >
                <RotateCcw size={15} /> Reset Filters
              </button>
            </div>
          )}
        </main>
      </div>

      {/* MOBILE FILTER DRAWER */}
      {isMobileFilterOpen && (
        <div className="mobile-filter-modal-overlay" onClick={() => setIsMobileFilterOpen(false)}>
          <div className="mobile-filter-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-filter-header">
              <div className="mobile-filter-title">
                <SlidersHorizontal size={18} />
                <h3>Filters & Sort</h3>
              </div>
              <button 
                type="button" 
                className="mobile-filter-close-btn"
                onClick={() => setIsMobileFilterOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="mobile-filter-content">
              {/* Category Section */}
              <div className="filter-sidebar-section">
                <h4 className="filter-sidebar-heading">Category</h4>
                <div className="mobile-cat-pill-wrap">
                  {categoriesList.map((cat) => {
                    const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
                    return (
                      <button
                        key={cat}
                        type="button"
                        className={`catalog-cat-pill ${isSelected ? 'active' : ''}`}
                        onClick={() => handleSelectCategory(cat)}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* In Stock */}
              <div className="filter-sidebar-section">
                <label className="filter-sidebar-checkbox-label">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="filter-sidebar-checkbox"
                  />
                  <span>In Stock Only</span>
                </label>
              </div>

              {/* Price Filter */}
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
              </div>

              {/* Sort By */}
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
            </div>

            <div className="mobile-filter-footer">
              <button
                type="button"
                className="mobile-filter-reset-btn"
                onClick={handleClearAllFilters}
              >
                Reset All
              </button>
              <button
                type="button"
                className="mobile-filter-apply-btn"
                onClick={() => setIsMobileFilterOpen(false)}
              >
                View {filteredProducts.length} Products
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Products;
