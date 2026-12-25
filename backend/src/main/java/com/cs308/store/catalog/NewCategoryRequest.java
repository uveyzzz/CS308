package com.cs308.store.catalog;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * The product manager's "add category" form (SCRUM-65).
 *
 * @param parentId null for a top-level category such as Women
 */
public record NewCategoryRequest(
        @NotBlank(message = "Name is required") @Size(max = 100) String name,
        @Size(max = 255) String description,
        Long parentId) {
}
