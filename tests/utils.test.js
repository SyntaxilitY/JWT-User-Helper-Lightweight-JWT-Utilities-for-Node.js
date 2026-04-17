const jwt = require("jsonwebtoken");
const {
  isBrowser,
  safeLocalStorageSet,
  safeLocalStorageGet,
  safeLocalStorageRemove,
  getTokenExpiry,
  isExpired,
} = require("../src/utils");

describe("utils", () => {
  const originalWindow = global.window;
  const originalLocalStorage = global.localStorage;

  afterEach(() => {
    if (typeof originalWindow === "undefined") {
      delete global.window;
    } else {
      global.window = originalWindow;
    }
    if (typeof originalLocalStorage === "undefined") {
      delete global.localStorage;
    } else {
      global.localStorage = originalLocalStorage;
    }
  });

  describe("isBrowser", () => {
    it("returns false when neither window nor localStorage are defined", () => {
      delete global.window;
      delete global.localStorage;
      expect(isBrowser()).toBe(false);
    });

    it("returns true when window is defined", () => {
      delete global.localStorage;
      global.window = {};
      expect(isBrowser()).toBe(true);
    });

    it("returns true when localStorage is defined", () => {
      delete global.window;
      global.localStorage = {
        setItem: () => {},
        getItem: () => null,
        removeItem: () => {},
      };
      expect(isBrowser()).toBe(true);
    });
  });

  describe("safeLocalStorage helpers", () => {
    let store;

    const setupLocalStorage = () => {
      store = {};
      global.localStorage = {
        setItem: jest.fn((key, value) => {
          store[key] = value;
        }),
        getItem: jest.fn((key) =>
          Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null
        ),
        removeItem: jest.fn((key) => {
          delete store[key];
        }),
      };
    };

    it("does not throw and is a no-op when not in a browser environment", () => {
      delete global.window;
      delete global.localStorage;

      expect(() => safeLocalStorageSet("a", "b")).not.toThrow();
      expect(safeLocalStorageGet("a")).toBeNull();
      expect(() => safeLocalStorageRemove("a")).not.toThrow();
    });

    it("sets, gets and removes values when running in a browser-like env", () => {
      setupLocalStorage();

      safeLocalStorageSet("token", "abc");
      expect(global.localStorage.setItem).toHaveBeenCalledWith("token", "abc");
      expect(store.token).toBe("abc");

      expect(safeLocalStorageGet("token")).toBe("abc");
      expect(global.localStorage.getItem).toHaveBeenCalledWith("token");

      expect(safeLocalStorageGet("missing")).toBeNull();

      safeLocalStorageRemove("token");
      expect(global.localStorage.removeItem).toHaveBeenCalledWith("token");
      expect(store.token).toBeUndefined();
    });
  });

  describe("getTokenExpiry", () => {
    it("returns the expiry in milliseconds for a valid token", () => {
      const secret = "secret";
      const token = jwt.sign({ user: { id: 1 } }, secret, { expiresIn: "1h" });
      const expiry = getTokenExpiry(token);

      expect(typeof expiry).toBe("number");
      expect(expiry).toBeGreaterThan(Date.now());
    });

    it("returns null when no exp claim is present", () => {
      const secret = "secret";
      const token = jwt.sign({ user: { id: 1 } }, secret, { noTimestamp: true });
      expect(getTokenExpiry(token)).toBeNull();
    });

    it("returns null for malformed tokens", () => {
      expect(getTokenExpiry("not-a-jwt")).toBeNull();
      expect(getTokenExpiry(undefined)).toBeNull();
      expect(getTokenExpiry(null)).toBeNull();
    });
  });

  describe("isExpired", () => {
    it("returns true for tokens without an expiry", () => {
      expect(isExpired(undefined)).toBe(true);
      expect(isExpired("not-a-jwt")).toBe(true);
    });

    it("returns false for a token that has not expired yet", () => {
      const token = jwt.sign({ user: { id: 1 } }, "secret", { expiresIn: "1h" });
      expect(isExpired(token)).toBe(false);
    });

    it("returns true for a token whose expiry is in the past", () => {
      const pastExp = Math.floor(Date.now() / 1000) - 60;
      const token = jwt.sign({ exp: pastExp, user: { id: 1 } }, "secret");
      expect(isExpired(token)).toBe(true);
    });
  });
});
