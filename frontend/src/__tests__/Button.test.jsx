import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Button from "../components/common/Button.jsx";

describe("Button", () => {
  it("renders its label and forwards clicks", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save profile</Button>);
    const button = screen.getByRole("button", { name: /save profile/i });
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("shows a spinner and disables itself while loading", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Send
      </Button>
    );
    const button = screen.getByRole("button", { name: /send/i });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button.querySelector("span[aria-hidden]")).not.toBeNull();
  });
});
