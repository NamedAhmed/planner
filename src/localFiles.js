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

// Keep imported file bytes out of localStorage, project links and JSON exports.
export async function localFiles(project, action = "list", payload) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("planner-library", 1);
    req.onupgradeneeded = () =>
      req.result
        .createObjectStore("files", { keyPath: "id" })
        .createIndex("project", "project");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "files",
        action === "list" ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("files");
      if (action === "add")
        for (const file of payload)
          store.add({
            file,
            id: crypto.randomUUID(),
            project,
            time: Date.now(),
          });
      if (action === "remove") store.delete(payload);
      // Put removed rows back (undo), with their old ids and times.
      if (action === "restore") for (const row of payload) store.put(row);
      if (action === "rename")
        store.get(payload.id).onsuccess = (e) => {
          const row = e.target.result;
          if (row)
            store.put({ ...row, file: new File([row.file], payload.name, { type: row.file.type, lastModified: row.file.lastModified }) });
        };
      const rows = store.index("project").getAll(project);
      tx.oncomplete = () =>
        resolve(rows.result.sort((a, b) => b.time - a.time));
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
