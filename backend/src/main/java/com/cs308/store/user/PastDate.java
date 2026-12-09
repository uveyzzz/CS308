package com.cs308.store.user;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

/**
 * A date as text ("2003-05-14") that is in the past and not before 1900. Empty is allowed: on the
 * profile it removes the date. The field is a String, not a LocalDate, because JSON cannot tell an
 * empty LocalDate from a missing one, and a missing field must keep its value.
 */
@Documented
@Constraint(validatedBy = PastDate.Validator.class)
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
public @interface PastDate {

    String message() default "must be a past date (YYYY-MM-DD)";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    LocalDate EARLIEST = LocalDate.of(1900, 1, 1);

    class Validator implements ConstraintValidator<PastDate, String> {

        /** Null or blank means "no date". Call only on values that passed the check. */
        public static LocalDate parse(String value) {
            return value == null || value.isBlank() ? null : LocalDate.parse(value.trim());
        }

        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            if (value == null || value.isBlank()) {
                return true;
            }
            try {
                LocalDate date = LocalDate.parse(value.trim());
                return date.isBefore(LocalDate.now()) && !date.isBefore(EARLIEST);
            } catch (DateTimeParseException e) {
                return false;
            }
        }
    }
}
