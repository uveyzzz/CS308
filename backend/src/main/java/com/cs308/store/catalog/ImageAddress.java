package com.cs308.store.catalog;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

/**
 * A product image address customers' browsers may load (SCRUM-78, requirement 17: defensive
 * programming): an https:// address, or a path inside our own product image folder. An empty
 * value is allowed, because the image is optional. The rules are in {@link ImageAddressValidator}.
 */
@Documented
@Constraint(validatedBy = ImageAddressValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT })
@Retention(RetentionPolicy.RUNTIME)
public @interface ImageAddress {

    String message() default "Use an https:// address or a path under " + ImageAddressValidator.OWN_FOLDER;

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
