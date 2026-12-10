import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import ProtectedRoute from "../routes/ProtectedRoute.jsx";
import PublicOnlyRoute from "../routes/PublicOnlyRoute.jsx";

let mockAuth = { user: null, loading: false };

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => mockAuth,
}));

function renderRoutes(initialPath = "/app/chat") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/app/chat"
          element={
            <ProtectedRoute>
              <div>APP CONTENT</div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <div>LOGIN CONTENT</div>
            </PublicOnlyRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    mockAuth = { user: null, loading: false };
  });

  it("redirects anonymous users to /login", () => {
    renderRoutes("/app/chat");
    expect(screen.queryByText("APP CONTENT")).not.toBeInTheDocument();
    expect(screen.getByText("LOGIN CONTENT")).toBeInTheDocument();
  });

  it("renders children for authenticated users", () => {
    mockAuth = { user: { id: 1, username: "aya" }, loading: false };
    renderRoutes("/app/chat");
    expect(screen.getByText("APP CONTENT")).toBeInTheDocument();
    expect(screen.queryByText("LOGIN CONTENT")).not.toBeInTheDocument();
  });

  it("renders a loader while auth state is resolving", async () => {
    mockAuth = { user: null, loading: true };
    const { container } = renderRoutes("/app/chat");
    await waitFor(() => {
      expect(container.querySelector(".animate-spin")).not.toBeNull();
    });
  });
});

describe("PublicOnlyRoute", () => {
  beforeEach(() => {
    mockAuth = { user: null, loading: false };
  });

  it("keeps anonymous users on public pages", () => {
    renderRoutes("/login");
    expect(screen.getByText("LOGIN CONTENT")).toBeInTheDocument();
  });

  it("redirects signed-in users into the app", () => {
    mockAuth = { user: { id: 1, username: "aya" }, loading: false };
    renderRoutes("/login");
    expect(screen.queryByText("LOGIN CONTENT")).not.toBeInTheDocument();
  });
});
