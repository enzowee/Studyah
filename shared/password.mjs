export const minPasswordLength = 8;
export const passwordHint = `At least ${minPasswordLength} characters, including one uppercase letter.`;

export function validNewPassword(value) {
  return (
    typeof value === "string" &&
    value.length <= 128 &&
    [...value].length >= minPasswordLength &&
    /\p{Lu}/u.test(value)
  );
}
