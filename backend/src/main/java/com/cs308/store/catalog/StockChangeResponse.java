package com.cs308.store.catalog;

/** The variant's stock after a successful change (SCRUM-70). */
public record StockChangeResponse(Long variantId, int stock) {
}
