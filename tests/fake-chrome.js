export function createEvent() {
  const listeners = [];
  return {
    listeners,
    addListener(listener) {
      if (typeof listener === 'function') listeners.push(listener);
    },
    removeListener(listener) {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    },
    hasListener(listener) {
      return listeners.includes(listener);
    },
  };
}

function clone(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

export function createStorageArea(initial = {}, onChanged = null) {
  const data = new Map(Object.entries(clone(initial)));

  function read(keys) {
    if (keys === null || keys === undefined) {
      return Object.fromEntries([...data.entries()].map(([key, value]) => [key, clone(value)]));
    }
    if (typeof keys === 'string') {
      return data.has(keys) ? { [keys]: clone(data.get(keys)) } : {};
    }
    if (Array.isArray(keys)) {
      const result = {};
      for (const key of keys) {
        if (data.has(key)) result[key] = clone(data.get(key));
      }
      return result;
    }
    if (typeof keys === 'object') {
      const result = {};
      for (const [key, fallback] of Object.entries(keys)) {
        result[key] = data.has(key) ? clone(data.get(key)) : clone(fallback);
      }
      return result;
    }
    return {};
  }

  return {
    data,
    async get(keys) {
      return read(keys);
    },
    async set(values) {
      const changes = {};
      for (const [key, value] of Object.entries(values)) {
        changes[key] = { oldValue: clone(data.get(key)), newValue: clone(value) };
        data.set(key, clone(value));
      }
      onChanged?.(changes, 'local');
    },
    async remove(keys) {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const key of list) data.delete(key);
    },
    async clear() {
      data.clear();
    },
    snapshot() {
      return read(null);
    },
  };
}

/**
 * 安装一个最小可用的 chrome 扩展 API 模拟层。
 * 只覆盖本扩展用到的 API，用于 Node 单元测试。
 */
export function installFakeChrome({ settings = {}, session = {} } = {}) {
  const onChanged = createEvent();
  const local = createStorageArea({}, (changes, areaName) => {
    onChanged.listeners.forEach((listener) => listener(changes, areaName));
  });
  local.data.set('settings', clone(settings));
  const sessionArea = createStorageArea(session, (changes, areaName) => {
    onChanged.listeners.forEach((listener) => listener(changes, areaName));
  });

  const events = {
    onInstalled: createEvent(),
    onStartup: createEvent(),
    onMessage: createEvent(),
    onWindowRemoved: createEvent(),
    onContextClicked: createEvent(),
    onConnect: createEvent(),
    onStorageChanged: onChanged,
  };

  const calls = {
    contextMenusCreate: [],
    contextMenusRemoveAll: 0,
    openPopup: 0,
    windowsCreate: [],
    windowsUpdate: [],
    tabsCreate: [],
    openOptionsPage: 0,
  };

  const chrome = {
    runtime: {
      id: 'fake-extension-id',
      getURL(path) {
        return `chrome-extension://fake-extension-id/${path}`;
      },
      openOptionsPage: async () => {
        calls.openOptionsPage += 1;
      },
      onInstalled: events.onInstalled,
      onStartup: events.onStartup,
      onMessage: events.onMessage,
      onConnect: events.onConnect,
    },
    storage: {
      local,
      session: sessionArea,
      onChanged: onChanged,
    },
    contextMenus: {
      async removeAll() {
        calls.contextMenusRemoveAll += 1;
      },
      create(properties) {
        calls.contextMenusCreate.push(properties);
      },
      onClicked: events.onContextClicked,
    },
    action: {
      async openPopup() {
        calls.openPopup += 1;
      },
    },
    windows: {
      async create(options) {
        calls.windowsCreate.push(options);
        return { id: 4242 };
      },
      async update(windowId, options) {
        calls.windowsUpdate.push({ windowId, options });
        return { id: windowId };
      },
      onRemoved: events.onWindowRemoved,
    },
    tabs: {
      async create(options) {
        calls.tabsCreate.push(options);
        return { id: 99 };
      },
    },
  };

  globalThis.chrome = chrome;
  return { chrome, local, session: sessionArea, events, calls };
}

export async function waitFor(predicate, { timeoutMs = 1500, intervalMs = 10 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = predicate();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error('waitFor timed out');
}
