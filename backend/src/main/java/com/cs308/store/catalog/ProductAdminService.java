package com.cs308.store.catalog;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.common.ConflictException;
import com.cs308.store.common.FieldValidationException;
import com.cs308.store.common.NotFoundException;

/**
 * The product manager adds and removes products and categories (SCRUM-65, requirement 12).
 * Nothing is ever deleted: orders, invoices, carts and reviews point to products, so a removed
 * product or category is only made inactive, and the shop's queries skip inactive rows.
 */
@Service
public class ProductAdminService {

    private final ProductAdminRepository products;
    private final CategoryAdminRepository categories;
    private final ProductDetailsRepository details;
    private final ProductVariantRepository variants;

    public ProductAdminService(ProductAdminRepository products, CategoryAdminRepository categories,
            ProductDetailsRepository details, ProductVariantRepository variants) {
        this.products = products;
        this.categories = categories;
        this.details = details;
        this.variants = variants;
    }

    @Transactional(readOnly = true)
    public List<AdminProductRow> products() {
        return products.findAllWithCategory().stream().map(AdminProductRow::from).toList();
    }

    /**
     * Adds the product, its details and its variants in one transaction: if any part fails,
     * none of it is saved, so a product without details or variants can never appear.
     */
    @Transactional
    public CreatedResponse addProduct(NewProductRequest request) {
        Category category = categories.findById(request.categoryId())
                .filter(Category::isActive)
                .orElseThrow(() -> new FieldValidationException("categoryId", "Choose an active category"));
        String serialNumber = request.serialNumber().trim();
        if (details.existsBySerialNumber(serialNumber)) {
            throw new FieldValidationException("serialNumber", "This serial number is already used");
        }
        checkVariantsAreDifferent(request.variants());

        String name = request.name().trim();
        String slug = Slugs.unique(Slugs.from(name), 220, products::existsBySlug);
        // A new product starts without a discount; discounts belong to the sales manager.
        Product product = products.save(new Product(category, name, slug, request.price(), BigDecimal.ZERO,
                blankToNull(request.mainImageUrl())));

        details.save(new ProductDetails(product.getId(), request.description().trim(), request.model().trim(),
                serialNumber, blankToNull(request.material()), blankToNull(request.careInstructions()),
                blankToNull(request.fit()), request.warrantyStatus().trim(), request.distributorName().trim(),
                blankToNull(request.distributorContact())));

        variants.saveAll(request.variants().stream()
                .map(v -> new ProductVariant(product.getId(), v.size().trim(), v.color().trim(), v.stock(),
                        sku(product.getId(), v)))
                .toList());
        return new CreatedResponse(product.getId(), product.getSlug());
    }

    /** Hides the product from the shop. Removing it twice is not an error. */
    @Transactional
    public void removeProduct(long productId) {
        Product product = products.findById(productId)
                .orElseThrow(() -> new NotFoundException("Product not found"));
        product.deactivate();
    }

    @Transactional(readOnly = true)
    public List<AdminCategoryRow> categories() {
        return categories.findAllRows();
    }

    @Transactional
    public CreatedResponse addCategory(NewCategoryRequest request) {
        Category parent = null;
        if (request.parentId() != null) {
            parent = categories.findById(request.parentId())
                    .filter(Category::isActive)
                    .orElseThrow(() -> new FieldValidationException("parentId", "Choose an active parent category"));
        }
        String name = request.name().trim();
        if (categories.nameTaken(name, request.parentId())) {
            throw new FieldValidationException("name", "A category with this name already exists here");
        }
        // Subcategories carry their parent's slug, like the seeded ones: women-tops, men-tops.
        String base = parent == null ? Slugs.from(name) : parent.getSlug() + "-" + Slugs.from(name);
        String slug = Slugs.unique(base, 120, categories::existsBySlug);
        Category category = categories.save(new Category(name, slug, parent, blankToNull(request.description())));
        return new CreatedResponse(category.getId(), category.getSlug());
    }

    /**
     * Hides the category. Refused while it still holds active products or subcategories: they
     * would silently disappear from the menu with it, so the manager removes or moves them first.
     */
    @Transactional
    public void removeCategory(long categoryId) {
        Category category = categories.findById(categoryId)
                .orElseThrow(() -> new NotFoundException("Category not found"));
        if (!category.isActive()) {
            return;
        }
        if (categories.existsByParentIdAndActiveTrue(categoryId)) {
            throw new ConflictException("Remove its subcategories first");
        }
        if (products.existsByCategoryIdAndActiveTrue(categoryId)) {
            throw new ConflictException("This category still has products. Remove them first");
        }
        category.deactivate();
    }

    /** "M / Black" twice, or "m / black" next to "M / Black", would break the unique size-colour rule. */
    private static void checkVariantsAreDifferent(List<NewProductRequest.NewVariant> list) {
        Set<String> seen = new HashSet<>();
        for (NewProductRequest.NewVariant v : list) {
            if (!seen.add(skuPart(v.size()) + "|" + skuPart(v.color()))) {
                throw new FieldValidationException("variants", "Each size and colour pair must be different");
            }
        }
    }

    /** Stock code such as P42-M-BLACK. The product id makes it unique across the shop. */
    static String sku(long productId, NewProductRequest.NewVariant v) {
        String sku = "P" + productId + "-" + skuPart(v.size()) + "-" + skuPart(v.color());
        return sku.length() <= 50 ? sku : sku.substring(0, 50);
    }

    private static String skuPart(String s) {
        return Slugs.from(s).toUpperCase(Locale.ROOT);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
