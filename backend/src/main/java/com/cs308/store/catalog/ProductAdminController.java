package com.cs308.store.catalog;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

/**
 * Catalog management for the product manager (SCRUM-65, requirement 12). Kept apart from
 * ProductController, which serves customers: different users, different rules.
 */
@RestController
@RequestMapping("/api/admin/products")
@PreAuthorize("hasRole('PRODUCT_MANAGER')")
public class ProductAdminController {

    private final ProductAdminService service;

    public ProductAdminController(ProductAdminService service) {
        this.service = service;
    }

    @GetMapping
    public List<AdminProductRow> products() {
        return service.products();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedResponse addProduct(@Valid @RequestBody NewProductRequest request) {
        return service.addProduct(request);
    }

    /** "Remove" makes the product inactive; see ProductAdminService#removeProduct. */
    @DeleteMapping("/{productId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeProduct(@PathVariable long productId) {
        service.removeProduct(productId);
    }

    @GetMapping("/categories")
    public List<AdminCategoryRow> categories() {
        return service.categories();
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedResponse addCategory(@Valid @RequestBody NewCategoryRequest request) {
        return service.addCategory(request);
    }

    @DeleteMapping("/categories/{categoryId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeCategory(@PathVariable long categoryId) {
        service.removeCategory(categoryId);
    }
}
