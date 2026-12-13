const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const BUILD_CODE_PREFIX = "KW-";
const BUILD_CODE_LENGTH = 8;

export function generateBuildCode() {
  let randomPart = "";

  for (let i = 0; i < BUILD_CODE_LENGTH; i++) {
    const randomIndex = Math.floor(Math.random() * ALPHABET.length);

    randomPart += ALPHABET[randomIndex];
  }

  return `${BUILD_CODE_PREFIX}${randomPart}`;
}

export function normalizeBuildCode(buildCode) {
  if (typeof buildCode !== "string") {
    return "";
  }

  return buildCode.trim().toUpperCase();
}

export function isValidBuildCodeFormat(buildCode) {
  const normalizedCode = normalizeBuildCode(buildCode);

  return /^KW-[A-Z]{8}$/.test(normalizedCode);
}
