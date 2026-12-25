package com.cs308.store.catalog;

/**
 * One category in the product manager's category list (SCRUM-65), removed ones included.
 *
 * @param parentId null for a top-level category
 */
public record AdminCategoryRow(Long id, String name, String slug, Long parentId, boolean active) {
}
