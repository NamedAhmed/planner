// The whiteboard's reference image lives in IndexedDB, never in localStorage or exports.
export async function reference(key, write) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("planner-references", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("images");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "images",
        write === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("images");
      const req =
        write === undefined
          ? store.get(key)
          : write === null
            ? store.delete(key)
            : store.put(write, key);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
