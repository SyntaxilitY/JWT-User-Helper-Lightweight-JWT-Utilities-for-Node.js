const jwt = require("jsonwebtoken");

const createLocalStorageMock = () => {
  const store = {};
  return {
    _store: store,
    setItem: jest.fn((key, value) => {
      store[key] = String(value);
    }),
    getItem: jest.fn((key) =>
      Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null
    ),
    removeItem: jest.fn((key) => {
      delete store[key];
    }),
  };
};

describe("jwt-user-helper (src/index.js)", () => {
  const SECRET = "unit-test-secret";
  let helper;

  beforeEach(() => {
    jest.resetModules();
    global.localStorage = createLocalStorageMock();
    helper = require("../src/index");
  });

  afterEach(() => {
    delete global.localStorage;
  });

  describe("generateToken", () => {
    it("produces a verifiable JWT with the given payload", () => {
      const token = helper.generateToken({ user: { id: 1, name: "Tariq" } }, SECRET);
      const decoded = jwt.verify(token, SECRET);
      expect(decoded.user).toEqual({ id: 1, name: "Tariq" });
      expect(decoded.exp).toBeGreaterThan(decoded.iat);
    });

    it("defaults to a 1h expiration when none is provided", () => {
      const before = Math.floor(Date.now() / 1000);
      const token = helper.generateToken({ user: { id: 1 } }, SECRET);
      const decoded = jwt.verify(token, SECRET);
      const oneHour = 60 * 60;
      expect(decoded.exp - before).toBeGreaterThanOrEqual(oneHour - 5);
      expect(decoded.exp - before).toBeLessThanOrEqual(oneHour + 5);
    });

    it("honors a custom expiresIn value", () => {
      const before = Math.floor(Date.now() / 1000);
      const token = helper.generateToken({ user: { id: 1 } }, SECRET, "2h");
      const decoded = jwt.verify(token, SECRET);
      const twoHours = 2 * 60 * 60;
      expect(decoded.exp - before).toBeGreaterThanOrEqual(twoHours - 5);
      expect(decoded.exp - before).toBeLessThanOrEqual(twoHours + 5);
    });
  });

  describe("verifyToken", () => {
    it("returns the decoded payload for a valid token", () => {
      const token = helper.generateToken({ user: { id: 7 } }, SECRET);
      const decoded = helper.verifyToken(token, SECRET);
      expect(decoded).not.toBeNull();
      expect(decoded.user).toEqual({ id: 7 });
    });

    it("returns null for a token signed with a different secret", () => {
      const token = helper.generateToken({ user: { id: 7 } }, SECRET);
      expect(helper.verifyToken(token, "other-secret")).toBeNull();
    });

    it("returns null for an expired token", () => {
      const token = jwt.sign({ user: { id: 1 } }, SECRET, { expiresIn: -10 });
      expect(helper.verifyToken(token, SECRET)).toBeNull();
    });

    it("returns null for a malformed token", () => {
      expect(helper.verifyToken("definitely-not-a-jwt", SECRET)).toBeNull();
      expect(helper.verifyToken(undefined, SECRET)).toBeNull();
      expect(helper.verifyToken(null, SECRET)).toBeNull();
    });
  });

  describe("saveToken / getToken / removeToken", () => {
    it("persists and retrieves a token through localStorage under __auth_token__", () => {
      helper.saveToken("abc.def.ghi");
      expect(global.localStorage.setItem).toHaveBeenCalledWith(
        "__auth_token__",
        "abc.def.ghi"
      );
      expect(helper.getToken()).toBe("abc.def.ghi");
    });

    it("returns null from getToken when no token has been saved", () => {
      expect(helper.getToken()).toBeNull();
    });

    it("removes the token from storage", () => {
      helper.saveToken("abc.def.ghi");
      helper.removeToken();
      expect(global.localStorage.removeItem).toHaveBeenCalledWith("__auth_token__");
      expect(helper.getToken()).toBeNull();
    });
  });

  describe("getCurrentUser", () => {
    it("returns the user from a valid saved token", () => {
      const token = helper.generateToken({ user: { id: 42, name: "Ada" } }, SECRET);
      helper.saveToken(token);
      expect(helper.getCurrentUser(SECRET)).toEqual({ id: 42, name: "Ada" });
    });

    it("returns null when no token is saved", () => {
      expect(helper.getCurrentUser(SECRET)).toBeNull();
    });

    it("returns null when the saved token cannot be verified", () => {
      const token = helper.generateToken({ user: { id: 1 } }, SECRET);
      helper.saveToken(token);
      expect(helper.getCurrentUser("wrong-secret")).toBeNull();
    });

    it("returns null when the decoded payload has no user claim", () => {
      const token = jwt.sign({ sub: "no-user" }, SECRET, { expiresIn: "1h" });
      helper.saveToken(token);
      expect(helper.getCurrentUser(SECRET)).toBeNull();
    });
  });

  describe("isAuthenticated", () => {
    it("returns true for a valid saved token", () => {
      const token = helper.generateToken({ user: { id: 1 } }, SECRET);
      helper.saveToken(token);
      expect(helper.isAuthenticated(SECRET)).toBe(true);
    });

    it("returns false when no token is saved", () => {
      expect(helper.isAuthenticated(SECRET)).toBe(false);
    });

    it("returns false when the saved token is invalid", () => {
      helper.saveToken("garbage-token");
      expect(helper.isAuthenticated(SECRET)).toBe(false);
    });
  });

  describe("isTokenExpired", () => {
    it("returns false for a valid, unexpired saved token", () => {
      const token = helper.generateToken({ user: { id: 1 } }, SECRET, "1h");
      helper.saveToken(token);
      expect(helper.isTokenExpired()).toBe(false);
    });

    it("returns true when no token is saved", () => {
      expect(helper.isTokenExpired()).toBe(true);
    });

    it("returns true when the saved token is already expired", () => {
      const pastExp = Math.floor(Date.now() / 1000) - 60;
      const token = jwt.sign({ exp: pastExp, user: { id: 1 } }, SECRET);
      helper.saveToken(token);
      expect(helper.isTokenExpired()).toBe(true);
    });
  });
});
