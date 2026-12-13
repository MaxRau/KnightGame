import { describe, expect, test } from "bun:test";
import { lintSource, lintUi } from "../../scripts/lint.ts";
import { ROOT } from "../helpers/content.ts";

const lint = (code: string) => lintSource(code, "x.tsx").map((i) => i.message);

describe("no JSX string literals lint", () => {
  test("src/ui is clean", async () => {
    expect(await lintUi(ROOT)).toEqual([]);
  });

  test("flags JSX text", () => {
    expect(lint(`const a = <p>Hello</p>;`)).toHaveLength(1);
  });

  test("flags literals rendered as children, including in ?: and &&", () => {
    expect(lint(`const a = <p>{"Hi"}</p>;`)).toHaveLength(1);
    expect(lint("const a = <p>{`Hi ${x}`}</p>;")).toHaveLength(1);
    expect(lint(`const a = <p>{x ? "Yes" : t("no")}</p>;`)).toHaveLength(1);
    expect(lint(`const a = <p>{x && "Shown"}</p>;`)).toHaveLength(1);
  });

  test("flags text-bearing attributes", () => {
    expect(lint(`const a = <button title="Save">{t("x")}</button>;`)).toHaveLength(1);
    expect(lint(`const a = <input aria-label={"Search"} placeholder="Find" />;`)).toHaveLength(2);
  });

  test("allows whitespace, class names, data attributes and text-layer calls", () => {
    expect(lint(`const a = <p className="x" data-id="y" type="button">{t("k")}{" "}<span className={x ? "a" : "b"} /></p>;`)).toEqual([]);
  });
});
