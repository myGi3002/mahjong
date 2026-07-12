// src/utils/shortId.ts
// 紛らわしい文字（O/I/L）を除いた、人が手入力しやすいアルファベットのみの共有用IDを生成する。
const CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export const generateShortId = (length = 3): string => {
    let out = '';
    for (let i = 0; i < length; i++) {
        out += CHARSET[Math.floor(Math.random() * CHARSET.length)];
    }
    return out;
};
