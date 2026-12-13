package com.cs308.store.review;

import java.util.Optional;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.cs308.store.catalog.ProductRepository;
import com.cs308.store.common.ConflictException;
import com.cs308.store.common.ForbiddenException;
import com.cs308.store.common.NotFoundException;
import com.cs308.store.common.PageResponse;

/** Ratings and comments (requirement 5, SCRUM-32). */
@Service
public class ReviewService {

    static final int MAX_PAGE_SIZE = 50;

    private final ReviewRepository reviews;
    private final ProductRepository products;

    public ReviewService(ReviewRepository reviews, ProductRepository products) {
        this.reviews = reviews;
        this.products = products;
    }

    /**
     * Saves a review and updates the product's average rating in the same transaction: if any
     * step fails, nothing is saved.
     *
     * The product row is locked first, so two reviews of the same product are handled one after
     * the other. That makes the duplicate check reliable and keeps the rating count exact.
     */
    @Transactional
    public Review create(long userId, long productId, CreateReviewRequest request) {
        products.lockActiveProduct(productId)
                .orElseThrow(() -> new NotFoundException("Product not found"));

        if (!reviews.hasDeliveredPurchase(userId, productId)) {
            throw new ForbiddenException("You can review a product only after it has been delivered to you");
        }
        if (reviews.existsByUserIdAndProductId(userId, productId)) {
            throw new ConflictException("You have already reviewed this product");
        }

        Review review = reviews.save(new Review(productId, userId, request.rating(), request.comment()));
        reviews.refreshProductRating(productId);
        return review;
    }

    /**
     * Adds a comment to the customer's own rating (requirement 5: rating and comment are separate
     * steps). A customer who rated first can comment later; the rating and the average do not
     * change. The comment waits for approval like any other. The product row is locked first, as
     * in create, so the review cannot change in between.
     */
    @Transactional
    public Review addComment(long userId, long productId, AddCommentRequest request) {
        products.lockActiveProduct(productId)
                .orElseThrow(() -> new NotFoundException("Product not found"));

        Review review = reviews.findByUserIdAndProductId(userId, productId)
                .orElseThrow(() -> new NotFoundException("Rate this product before writing a comment"));
        if (!review.canAddComment()) {
            throw new ConflictException("You have already commented on this product");
        }

        review.addComment(request.comment());
        return reviews.save(review);
    }

    /** The customer's own review of the product, if any: the product page uses it to pick the right form. */
    @Transactional(readOnly = true)
    public Optional<Review> findOwn(long userId, long productId) {
        return reviews.findByUserIdAndProductId(userId, productId);
    }

    /** Every rating is listed; a comment only once it is approved. */
    @Transactional(readOnly = true)
    public PageResponse<PublicReview> listForProduct(long productId, int page, int size) {
        if (!products.existsByIdAndActiveTrue(productId)) {
            throw new NotFoundException("Product not found");
        }
        return PageResponse.from(reviews.findRowsByProductId(productId, pageRequest(page, size)),
                PublicReview::from);
    }

    static Pageable pageRequest(int page, int size) {
        return PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
    }
}
