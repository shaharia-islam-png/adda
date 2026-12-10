import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Input from "../components/common/Input.jsx";
import { useDebounce } from "../hooks/index.js";
import { renderHook } from "@testing-library/react";
import { formatDuration, formatTime } from "../constants/index.js";

describe("Input", () => {
  it("shows labels, hints and errors", () => {
    const { rerender } = render(<Input label="Email" hint="We never share it." />);
    expect(screen.getByText("Email")).toBeInTheDocument();
    expect(screen.getByText("We never share it.")).toBeInTheDocument();

    // When there's an error, the hint is replaced by the alert message.
    rerender(<Input label="Email" hint="We never share it." error="Enter a valid email." />);
    expect(screen.queryByText("We never share it.")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email.");
  });

  it("toggles password visibility", async () => {
    render(<Input label="Password" type="password" />);
    const input = screen.getByLabelText("Password", { exact: true });
    expect(input).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByRole("button", { name: /show password/i }));
    expect(input).toHaveAttribute("type", "text");
    await userEvent.click(screen.getByRole("button", { name: /hide password/i }));
    expect(input).toHaveAttribute("type", "password");
  });
});

describe("useDebounce", () => {
  it("delays updates", async () => {
    const { result, rerender } = renderHook(({ value }) => useDebounce(value, 50), {
      initialProps: { value: "a" },
    });
    rerender({ value: "ab" });
    expect(result.current).toBe("a");
    await waitFor(() => expect(result.current).toBe("ab"), { timeout: 200 });
  });
});

describe("format helpers", () => {
  it("formats call durations", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(75)).toBe("1:15");
    expect(formatDuration(null)).toBe("0:00");
  });

  it("formats timestamps", () => {
    const now = new Date();
    expect(formatTime(now.toISOString())).toMatch(/\d\d?:\d\d/);
  });
});
