package com.cs308.store.catalog;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.NotFoundException;

/**
 * The product manager sees and sets the stock of each size and colour (SCRUM-70, requirement 12).
 * Checkout and cancelling change the same numbers at the same time, so a change is saved only if the
 * stock is still what the manager saw (compare-and-set); otherwise the manager gets a 409 with the
 * current value instead of silently undoing an order.
 */
@Service
public class StockAdminService {

    private final ProductVariantRepository variants;

    public StockAdminService(ProductVariantRepository variants) {
        this.variants = variants;
    }

    @Transactional(readOnly = true)
    public List<StockRow> stock() {
        return variants.findStockRows();
    }

    @Transactional
    public StockChangeResponse changeStock(long variantId, StockChangeRequest request) {
        if (variants.setStockIfUnchanged(variantId, request.expectedStock(), request.stock()) == 1) {
            return new StockChangeResponse(variantId, request.stock());
        }
        // 0 rows: either the variant does not exist, or its stock is no longer the value the manager saw.
        int current = variants.findStockQuantity(variantId)
                .orElseThrow(() -> new NotFoundException("Variant not found"));
        throw new ConflictException("The stock changed to " + current
                + " while you were editing (probably an order or a cancellation). Check it and save again.");
    }
}
