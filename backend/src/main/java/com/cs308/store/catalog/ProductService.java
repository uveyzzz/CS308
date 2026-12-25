package com.cs308.store.catalog;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.NotFoundException;
import com.cs308.store.common.PageResponse;

/** Read side of the catalog: what guests and customers see. Changing the catalog is not done here. */
@Service
@Transactional(readOnly = true)
public class ProductService {

    static final int MAX_PAGE_SIZE = 48;

    private static final BigDecimal NO_MAX_PRICE = new BigDecimal("9999999999.99");
    private static final List<String> LETTER_SIZES = List.of("XS", "S", "M", "L", "XL", "XXL");

    /** Used when the request does not choose a sort. */
    static final Sort DEFAULT_SORT = ProductSort.NEWEST.toSort();

    private final ProductRepository products;
    private final ProductDetailsRepository details;
    private final ProductVariantRepository variants;
    private final CategoryService categoryService;

    public ProductService(ProductRepository products, ProductDetailsRepository details,
            ProductVariantRepository variants, CategoryService categoryService) {
        this.products = products;
        this.details = details;
        this.variants = variants;
        this.categoryService = categoryService;
    }

    public PageResponse<ProductSummary> list(int page, int size, String categorySlug) {
        return list(page, size, categorySlug, ProductSort.NEWEST);
    }

    public PageResponse<ProductSummary> list(int page, int size, String categorySlug, ProductSort sort) {
        return list(page, size, categorySlug, sort, null);
    }

    /**
     * @param categorySlug null or blank lists every product; otherwise only that category and
     *                     its subcategories. An unknown category is a 404, not an empty list.
     * @param sort         the order chosen by the user (SCRUM-20); null means newest first.
     * @param search       what the user typed in the search bar (SCRUM-19). Matches the name or the
     *                     description, ignoring case. null or blank means no search.
     */
    public PageResponse<ProductSummary> list(int page, int size, String categorySlug, ProductSort sort,
            String search) {
        Pageable pageable = pageRequest(page, size, sort);
        String pattern = SearchText.toPattern(search);
        Page<Product> result;
        if (categorySlug == null || categorySlug.isBlank()) {
            result = pattern == null
                    ? products.findByActiveTrue(pageable)
                    : products.search(pattern, pageable);
        } else {
            Set<Long> categoryIds = categoryService.subtreeIds(categorySlug);
            result = pattern == null
                    ? products.findByActiveTrueAndCategoryIdIn(categoryIds, pageable)
                    : products.searchInCategories(pattern, categoryIds, pageable);
        }
        return PageResponse.from(result, ProductSummary::from);
    }

    /** List with size, colour and price filters, combined with category, search and sort (SCRUM-21). */
    public PageResponse<ProductSummary> list(int page, int size, String categorySlug, ProductSort sort,
            String search, ProductFilters filters) {
        if (filters.isEmpty()) {
            return list(page, size, categorySlug, sort, search);
        }
        String pattern = SearchText.toPattern(search);
        boolean allCategories = categorySlug == null || categorySlug.isBlank();
        // IN needs a non-empty list even when its flag switches it off.
        Set<Long> categoryIds = allCategories ? Set.of(-1L) : categoryService.subtreeIds(categorySlug);
        Page<Product> result = products.filter(pattern == null ? "%" : pattern,
                allCategories, categoryIds,
                filters.sizes().isEmpty(), orDummy(filters.sizes()),
                filters.colors().isEmpty(), orDummy(filters.colors()),
                filters.minPrice() == null ? BigDecimal.ZERO : filters.minPrice(),
                filters.maxPrice() == null ? NO_MAX_PRICE : filters.maxPrice(),
                pageRequest(page, size, sort));
        return PageResponse.from(result, ProductSummary::from);
    }

    public FilterOptions filterOptions(String categorySlug) {
        List<Object[]> pairs = categorySlug == null || categorySlug.isBlank()
                ? variants.findOptions()
                : variants.findOptionsInCategories(categoryService.subtreeIds(categorySlug));
        List<String> sizes = pairs.stream().map(pair -> (String) pair[0]).distinct()
                .sorted(Comparator.comparingInt(ProductService::sizeRank).thenComparing(Comparator.naturalOrder()))
                .toList();
        List<String> colors = pairs.stream().map(pair -> (String) pair[1]).distinct().sorted().toList();
        return new FilterOptions(sizes, colors);
    }

    /** XS..XXL in wearing order; other sizes (shoe numbers, ONE) come after. */
    private static int sizeRank(String size) {
        int rank = LETTER_SIZES.indexOf(size);
        return rank < 0 ? LETTER_SIZES.size() : rank;
    }

    private static List<String> orDummy(List<String> values) {
        return values.isEmpty() ? List.of("") : values;
    }

    public ProductDetailResponse getBySlug(String slug) {
        Product product = products.findBySlugAndActiveTrue(slug)
                .orElseThrow(() -> new NotFoundException("Product not found"));
        return ProductDetailResponse.from(product,
                details.findById(product.getId()).orElse(null),
                variants.findByProductIdOrderByIdAsc(product.getId()));
    }

    static Pageable pageRequest(int page, int size) {
        return pageRequest(page, size, ProductSort.NEWEST);
    }

    /** Out-of-range values are clamped instead of rejected, so a hand-typed URL still works. */
    static Pageable pageRequest(int page, int size, ProductSort sort) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        ProductSort safeSort = sort == null ? ProductSort.NEWEST : sort;
        return PageRequest.of(safePage, safeSize, safeSort.toSort());
    }
}