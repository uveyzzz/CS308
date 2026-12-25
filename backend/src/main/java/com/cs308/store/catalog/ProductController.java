package com.cs308.store.catalog;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.cs308.store.common.PageResponse;

/**
 * Public catalog endpoints. SecurityConfig lets anyone GET /api/products/**, so guests can
 * browse without an account (requirement 4).
 */
@RestController
@RequestMapping("/api/products")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    /**
     * GET /api/products?page=0&size=12 (page is zero-based), optionally &category=women,
     * &sizes=S,M &colors=Black &minPrice=100 &maxPrice=500,
     * &sort=newest|price_asc|price_desc|popular and &q=gömlek (search in name and description)
     */
    @GetMapping
    public PageResponse<ProductSummary> list(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size, @RequestParam(required = false) String category,
            @RequestParam(required = false) String sort, @RequestParam(required = false) String q,
            @RequestParam(required = false) List<String> sizes, @RequestParam(required = false) List<String> colors,
            @RequestParam(required = false) String minPrice, @RequestParam(required = false) String maxPrice) {
        ProductFilters filters = ProductFilters.of(sizes, colors, minPrice, maxPrice);
        if (filters.isEmpty()) {
            return productService.list(page, size, category, ProductSort.fromParam(sort), q);
        }
        return productService.list(page, size, category, ProductSort.fromParam(sort), q, filters);
    }

    /** GET /api/products/filters?category=women: the sizes and colours to offer. */
    @GetMapping("/filters")
    public FilterOptions filters(@RequestParam(required = false) String category) {
        return productService.filterOptions(category);
    }

    /** GET /api/products/basic-tee-black */
    @GetMapping("/{slug}")
    public ProductDetailResponse get(@PathVariable String slug) {
        return productService.getBySlug(slug);
    }
}
