import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ThemeToggle } from "@/components/ThemeToggle";

describe("Theme preference", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });
  afterEach(cleanup);

  it("uses dark mode as the default", () => {
    render(<ThemeToggle />);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("switches to dark mode and remembers it after remounting", () => {
    localStorage.setItem("pa-sparet-theme", "light");
    const first = render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button", { name: "Byt till mörkt läge" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("pa-sparet-theme")).toBe("dark");
    first.unmount();
    document.documentElement.classList.remove("dark");
    render(<ThemeToggle />);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("allows switching back to light mode", () => {
    localStorage.setItem("pa-sparet-theme", "dark");
    render(<ThemeToggle />);
    fireEvent.click(screen.getByRole("button", { name: "Byt till ljust läge" }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("pa-sparet-theme")).toBe("light");
  });

  it("restores a saved light preference", () => {
    localStorage.setItem("pa-sparet-theme", "light");
    render(<ThemeToggle />);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("returns to the dark default when the saved preference is removed", () => {
    localStorage.setItem("pa-sparet-theme", "light");
    render(<ThemeToggle />);
    fireEvent(window, new StorageEvent("storage", { key: "pa-sparet-theme", newValue: null }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});