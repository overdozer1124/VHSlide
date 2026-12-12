/**
 * 端末側の作品コピー（自動保存）の書き込み。
 *
 * localStorage はブラウザがサイト全体に割り当てる容量が小さく、
 * 開いた作品すべての端末コピーが残ると新しい書き込みが失敗する。
 * 失敗したら、クラウドに実物がある他の作品の端末コピー
 * （vhslide-cloud-deck:*）を整理して一度だけ書き直す。端末だけに
 * ある作品（vhslide-deck-v1）や他のキーは決して消さない。
 */
export function saveLocalDeckCopy(key: string, json: string): boolean {
  try {
    localStorage.setItem(key, json);
    return true;
  } catch {
    /* 容量不足など。整理して再試行する。 */
  }
  try {
    const evictable: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const candidate = localStorage.key(i);
      if (
        candidate &&
        candidate.startsWith("vhslide-cloud-deck:") &&
        candidate !== key
      )
        evictable.push(candidate);
    }
    for (const candidate of evictable) localStorage.removeItem(candidate);
    localStorage.setItem(key, json);
    return true;
  } catch {
    return false;
  }
}
