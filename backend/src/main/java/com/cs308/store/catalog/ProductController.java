package com.cs308.store.catalog;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.cs308.store.common.PageResponse;

@RestController
@RequestMapping("/api/products")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }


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

    @GetMapping("/filters")
    public FilterOptions filters(@RequestParam(required = false) String category) {
        return productService.filterOptions(category);
    }

    @GetMapping("/{slug}")
    public ProductDetailResponse get(@PathVariable String slug) {
        return productService.getBySlug(slug);
    }
}
