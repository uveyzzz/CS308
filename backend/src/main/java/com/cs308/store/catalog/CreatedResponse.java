package com.cs308.store.catalog;

/** Answer to an "add" request: the new row's id and its URL slug. */
public record CreatedResponse(Long id, String slug) {
}
