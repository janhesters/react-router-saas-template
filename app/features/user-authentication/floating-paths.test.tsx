import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { FloatingPaths } from "./floating-paths";
import { render, waitFor } from "~/test/react-test-utils";

const dashPatterns = (container: HTMLElement) =>
  [...container.querySelectorAll("path")].map((path) =>
    path.getAttribute("stroke-dasharray"),
  );

/**
 * Browsers mark the finished promise of a canceled animation as handled, as
 * the Web Animations spec asks. Happy DOM doesn't, so Motion's cancels on
 * unmount would end the run with unhandled rejections.
 */
const animate: Element["animate"] = Reflect.get(Element.prototype, "animate");

describe("FloatingPaths", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "animate").mockImplementation(function (
      this: Element,
      ...args: Parameters<Element["animate"]>
    ) {
      const animation = Reflect.apply(animate, this, args) as Animation;
      animation.finished.catch(() => {});
      return animation;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("given: the paths start animating, should: keep a gap of the whole path length between their segments", async () => {
    const { container } = render(<FloatingPaths position={1} />);
    const firstPaint = dashPatterns(container);

    await waitFor(() => {
      expect(dashPatterns(container)).not.toEqual(firstPaint);
    });

    const gaps = dashPatterns(container).map((pattern) =>
      Number(pattern?.split(" ")[1]),
    );
    expect(gaps).toHaveLength(36);
    expect(new Set(gaps)).toEqual(new Set([1]));
  });
});
