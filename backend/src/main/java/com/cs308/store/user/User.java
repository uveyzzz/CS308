package com.cs308.store.user;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;

import com.cs308.store.common.AddressConverter;
import com.cs308.store.common.TaxIdConverter;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * A row of the users table. The role has no setter on purpose: no request can change it,
 * and it is decided only when the account is created.
 */
@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String fullName;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false, length = 100)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role role;

    /** Stored encrypted, like the billing address (SCRUM-83); these fields always hold the plain text. */
    @Convert(converter = AddressConverter.class)
    @Column
    private String homeAddress;

    /** The default billing address for checkout (SCRUM-52). The order keeps its own copy. */
    @Convert(converter = AddressConverter.class)
    @Column
    private String billingAddress;

    /** Stored encrypted (TaxIdConverter); this field always holds the plain value. Null when not given. */
    @Convert(converter = TaxIdConverter.class)
    @Column(name = "tax_id")
    private String taxId;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private Gender gender;

    @Column
    private LocalDate birthDate;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    /** JPA needs an empty constructor; application code uses the one below. */
    protected User() {
    }

    public User(String fullName, String email, String passwordHash, Role role, String homeAddress) {
        this.fullName = fullName;
        this.email = email;
        this.passwordHash = passwordHash;
        this.role = role;
        this.homeAddress = homeAddress;
        this.createdAt = Instant.now();
    }

    /**
     * Emails are stored trimmed and in lower case, so "Ada@X.com" and "ada@x.com" are one account.
     * Locale.ROOT matters: under a Turkish locale "INFO" would become "ınfo".
     */
    public static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    /** Pass a normalized address (normalizeEmail). Uniqueness is checked by the database. */
    public void setEmail(String email) {
        this.email = email;
    }

    public void setHomeAddress(String homeAddress) {
        this.homeAddress = homeAddress;
    }

    public void setBillingAddress(String billingAddress) {
        this.billingAddress = billingAddress;
    }

    public void setTaxId(String taxId) {
        this.taxId = taxId;
    }

    public void setGender(Gender gender) {
        this.gender = gender;
    }

    public void setBirthDate(LocalDate birthDate) {
        this.birthDate = birthDate;
    }

    public Long getId() {
        return id;
    }

    public String getFullName() {
        return fullName;
    }

    public String getEmail() {
        return email;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public Role getRole() {
        return role;
    }

    public String getHomeAddress() {
        return homeAddress;
    }

    public String getBillingAddress() {
        return billingAddress;
    }

    public String getTaxId() {
        return taxId;
    }

    public Gender getGender() {
        return gender;
    }

    public LocalDate getBirthDate() {
        return birthDate;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
