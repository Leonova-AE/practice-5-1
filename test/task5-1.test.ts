import { describe, it, expect } from "vitest";
import { parseBookList } from "../src/api";
import { initApp } from "../src/loading";
import type { BookSource, AsyncState } from "../src/loading";
import type { Book } from "../src/task1-types";

const validDto = {
  id: "b-101",
  title: "Солярис",
  author: "Станислав Лем",
  year: 1961,
  rating: 5,
};

const validBook: Book = {
  id: "b-101",
  title: "Солярис",
  authors: ["Станислав Лем"],
  year: 1961,
  rating: 5,
};

describe("parseBookList — маппинг и валидация", () => {

  it("маппит одну корректную запись в Book", () => {
    const result = parseBookList([validDto]);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("b-101");
    expect(result[0].title).toBe("Солярис");
    expect(result[0].authors).toEqual(["Станислав Лем"]);
  });

  it("бросает books[i].field для повреждённой записи", () => {
    const damaged: unknown[] = [
      validDto,
      { ...validDto, id: "b-102", author: null },
    ];

    expect(() => parseBookList(damaged))
      .toThrow("books[1].author");
  });

  it("возвращает пустой массив для пустого ответа", () => {
    expect(parseBookList([])).toEqual([]);
  });

  it("бросает 'books' если корень не массив", () => {
    expect(() => parseBookList({})).toThrow("books");
    expect(() => parseBookList(42)).toThrow("books");
  });
});

describe("initApp — сценарий загрузки", () => {

  it("показывает пустой каталог после успешной загрузки", async () => {
    const states: AsyncState<Book[]>[] = [];
    const source: BookSource = { load: async () => [] };

    await initApp(source, state => states.push(state));

    expect(states).toEqual([
      { status: "loading" },
      { status: "success", data: [] },
    ]);
  });

  it("показывает один Book после успешной загрузки", async () => {
    const states: AsyncState<Book[]>[] = [];
    const source: BookSource = {
      load: async () => [validBook],
    };

    await initApp(source, state => states.push(state));

    expect(states).toEqual([
      { status: "loading" },
      { status: "success", data: [validBook] },
    ]);
  });

  it("публикует error с сообщением 4.1 при отказе источника", async () => {
    const states: AsyncState<Book[]>[] = [];

    const source: BookSource = {
      load: async () => {
        throw new Error("Источник недоступен");
      },
    };

    await initApp(source, state => states.push(state));

    expect(states).toEqual([
      { status: "loading" },
      {
        status: "error",
        message: "Сбой сети. Не удалось загрузить книги."
      },
    ]);
  });

  it("повторный вызов после отказа завершается успехом (сценарий Retry)", async () => {
    const states: AsyncState<Book[]>[] = [];
    let attempts = 0;

    const source: BookSource = {
      load: async () => {
        attempts += 1;

        if (attempts === 1) {
          throw new Error("Источник недоступен");
        }

        return [];
      },
    };

    await initApp(source, state => states.push(state));
    await initApp(source, state => states.push(state));

    expect(states).toEqual([
      { status: "loading" },
      {
        status: "error",
        message: "Сбой сети. Не удалось загрузить книги."
      },
      { status: "loading" },
      { status: "success", data: [] },
    ]);
  });
});