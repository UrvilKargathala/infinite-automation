/**
 * Deleting a user keeps their row, because chat messages, complaints and history point at it: they are switched to
 * Inactive, their password is removed, and their email becomes this placeholder (which frees the real one).
 * Every list of users leaves these rows out.
 */
export const DELETED_EMAIL_DOMAIN = "@deleted.invalid";

export const isDeletedUser = (email: unknown) => typeof email === "string" && email.endsWith(DELETED_EMAIL_DOMAIN);
