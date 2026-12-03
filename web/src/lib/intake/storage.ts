const DB_NAME = "noslop-intake-materials-v1";
const STORE = "materials";
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Browser storage is blocked by another tab"));
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = operation(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error("Storage transaction aborted"));
    };
  });
}
export const storeMaterial = (id: string, blob: Blob) =>
  transaction("readwrite", (s) => s.put(blob, id));
export const removeMaterial = (id: string) => transaction("readwrite", (s) => s.delete(id));
export const clearMaterials = () => transaction("readwrite", (s) => s.clear());
export async function loadMaterials(): Promise<Map<string, Blob>> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const map = new Map<string, Blob>();
    const cursor = tx.objectStore(STORE).openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (c) {
        if (typeof c.key === "string" && c.value instanceof Blob) map.set(c.key, c.value);
        c.continue();
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve(map);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
