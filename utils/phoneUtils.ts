
export const normalizePhone = (phone: string, defaultCountryCode: string = ''): string => {
    // 1. Remove non-numeric characters
    let cleaned = phone.replace(/[^0-9]/g, '');

    // 2. If it's empty, return as is
    if (!cleaned) return '';

    // 3. Simple logic: If length is 10 (common local length), prepend country code
    // This is a heuristic. Ideally, we'd use libphonenumber-js, but for this lightweight app:
    if (cleaned.length === 10 && defaultCountryCode) {
        return defaultCountryCode.replace(/[^0-9]/g, '') + cleaned;
    }

    // 4. If it starts with '0', remove it (common in some countries like UK/Aus before CC, or local dialing)
    // But be careful, some CCs might start with something similar? 
    // Standard format usually doesn't have leading 0 for intl format.
    if (cleaned.startsWith('0')) {
        cleaned = cleaned.substring(1);
    }

    return cleaned;
};

export const isValidPhone = (phone: string): boolean => {
    // Simple validation rule: 
    // - Must be numeric (handled by keeping it string but checking content)
    // - Length between 10 and 15 digits (ITU E.164 standard is max 15)
    const cleaned = phone.replace(/[^0-9]/g, '');
    return cleaned.length >= 10 && cleaned.length <= 15;
};
