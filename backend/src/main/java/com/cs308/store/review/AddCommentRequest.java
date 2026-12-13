package com.cs308.store.review;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of PUT /api/products/{productId}/reviews/mine/comment: a comment for a rating given earlier. */
public record AddCommentRequest(
        @NotBlank(message = "Comment is required")
        @Size(max = 2000, message = "Comment must be at most 2000 characters")
        String comment) {
}
