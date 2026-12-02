import { initApp } from './loading';
import type { AsyncState, BookSource } from './loading';
import './styles.css';
import type { Book } from './task1-types';
import { applyFilters, filterByAuthor, filterByMinYear } from './task3-filters';
import { createBookFromForm } from './task4-integration';
import { filterByTitle, sortBooks } from './task5-utils';
import { BookCatalog } from './task6-classes';
import { Wishlist } from './task7-wishlist';
import { fetchBooks, saveBook, deleteBook } from './api';

// ============================================================
// СОСТОЯНИЕ ПРИЛОЖЕНИЯ
// ============================================================

let state: AsyncState<Book[]> = { status: 'idle' };

let catalog = new BookCatalog('main', []);
let wishlist = new Wishlist();

let saveErrorMessage = '';
let saving = false;
let errorTimer: ReturnType<typeof setTimeout> | undefined;

try {
  const savedWishlist = localStorage.getItem('wishlist');
  if (savedWishlist) {
    wishlist = new Wishlist(JSON.parse(savedWishlist));
  }
} catch (error) {
  console.error('Ошибка загрузки избранного:', error);
}

function saveWishlist(): void {
  localStorage.setItem(
    'wishlist',
    JSON.stringify(wishlist.getFavoriteIds())
  );
}

// ============================================================
// DOM-ЭЛЕМЕНТЫ
// ============================================================

const bookList = document.querySelector<HTMLDivElement>('#bookList')!;
const wishlistContainer = document.querySelector<HTMLDivElement>('#wishlistContainer')!;
const form = document.querySelector<HTMLFormElement>('#bookForm')!;
const filterBtn = document.querySelector<HTMLButtonElement>('#applyFilters')!;
const authorInput = document.querySelector<HTMLInputElement>('#filterAuthor')!;
const yearInput = document.querySelector<HTMLInputElement>('#filterYear')!;
const formErrorElement = document.querySelector<HTMLDivElement>('#errorMessage')!;
const searchInput = document.querySelector<HTMLInputElement>('#searchInput')!;
const sortBySelect = document.querySelector<HTMLSelectElement>('#sortBy')!;

// ============================================================
// ОТОБРАЖЕНИЕ ОШИБОК СОХРАНЕНИЯ
// ============================================================

function showSaveError(message: string): void {
  saveErrorMessage = message;

  if (errorTimer !== undefined) {
    clearTimeout(errorTimer);
  }

  render();

  errorTimer = setTimeout(() => {
    saveErrorMessage = '';
    render();
  }, 3000);
}

// ============================================================
// АСИНХРОННОЕ СОХРАНЕНИЕ
// ============================================================



// ============================================================
// КАРТОЧКА КНИГИ
// ============================================================

function createBookCard(book: Book): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'book-card';

  const titleEl = document.createElement('h3');
  titleEl.textContent =
    `${book.title} — ${book.authors.join(', ')}${book.year ? `, ${book.year}` : ''}`;

  card.append(titleEl);

  if (book.rating !== undefined) {
    const ratingEl = document.createElement('p');
    ratingEl.textContent = `Рейтинг: ${book.rating}`;
    card.append(ratingEl);
  }

  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = 'Удалить';
  deleteBtn.disabled = saving;

  deleteBtn.addEventListener('click', async () => {
  if (state.status !== 'success') return;

  const rest = state.data.filter((b) => b.id !== book.id);

  try {
    await deleteBook(book.id);

    catalog.removeBook(book.id);

    state = {
      status: 'success',
      data: rest
    };

    render();
  } catch (error) {
    showSaveError(error);
  }
});

  card.append(deleteBtn);

  const favBtn = document.createElement('button');
  favBtn.textContent = wishlist.has(book.id)
    ? '❤️ В избранном'
    : '🤍 В избранное';

  favBtn.addEventListener('click', () => {
    wishlist.toggle(book.id);
    saveWishlist();
    render();
  });

  card.append(favBtn);

  return card;
}

// ============================================================
// ОТРИСОВКА СПИСКА
// ============================================================

function renderBooks(books: Book[]): void {
  bookList.innerHTML = '';

  if (books.length === 0) {
    bookList.textContent = 'Книги не найдены. Попробуйте изменить фильтры.';
    return;
  }

  books.forEach(book => {
    bookList.append(createBookCard(book));
  });
}

function renderWishlist(): void {
  wishlistContainer.innerHTML = '';

  const favBooks = wishlist.getFavorites(catalog);

  if (favBooks.length === 0) {
    wishlistContainer.textContent = 'Пока ничего не добавлено';
    return;
  }

  favBooks.forEach(book => {
    wishlistContainer.append(createBookCard(book));
  });
}

// ============================================================
// ФИЛЬТРАЦИЯ И СОРТИРОВКА
// ============================================================

function updateView(books: Book[]): void {
  const filters: ((book: Book) => boolean)[] = [];

  if (authorInput.value.trim()) {
    filters.push(filterByAuthor(authorInput.value.trim()));
  }

  if (yearInput.value) {
    filters.push(filterByMinYear(parseInt(yearInput.value, 10)));
  }

  if (searchInput.value.trim()) {
    filters.push(filterByTitle(searchInput.value.trim()));
  }

  const filtered = applyFilters(books, filters);
  const sorted = sortBooks(
    filtered,
    sortBySelect.value as 'year' | 'rating'
  );

  renderBooks(sorted);
  renderWishlist();
}

// ============================================================
// ПАТТЕРН ASYNCSTATE И ГЛАВНАЯ ФУНКЦИЯ RENDER
// ============================================================

function render(): void {
  formErrorElement.textContent = saveErrorMessage;

  switch (state.status) {
    case 'idle':
      bookList.textContent = 'Подготовка приложения...';
      wishlistContainer.innerHTML = '';
      break;

    case 'loading':
      bookList.textContent = '⏳ Загрузка данных...';
      wishlistContainer.innerHTML = '';
      break;

    case 'success':
      updateView(state.data);
      break;

    case 'error': {
      bookList.innerHTML = '';
      wishlistContainer.innerHTML = '';

      const errorBlock = document.createElement('div');
      errorBlock.style.color = '#dc2626';

      const message = document.createElement('p');
      message.textContent = state.message;

      const retryBtn = document.createElement('button');
      retryBtn.textContent = 'Повторить попытку';
      retryBtn.addEventListener('click', () => {
        void startLoading();
      });

      errorBlock.append(message, retryBtn);
      bookList.append(errorBlock);
      break;
    }
  }
}

// ============================================================
// АСИНХРОННАЯ ИНИЦИАЛИЗАЦИЯ
// ============================================================

function publish(nextState: AsyncState<Book[]>): void {
  state = nextState;

  if (nextState.status === 'success') {
    catalog = new BookCatalog('main', nextState.data);
  }

  render();
}

const memorySource: BookSource = {
  async load() {
    return [{
      id: 'local-1',
      title: 'Солярис',
      authors: ['Станислав Лем']
    }];
  },
};

const httpSource: BookSource = {
  load: fetchBooks
};

const source: BookSource = httpSource;

const startLoading = () => initApp(source, publish);

// ============================================================
// АСИНХРОННОЕ ДОБАВЛЕНИЕ КНИГИ
// ============================================================

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  saveErrorMessage = '';

  let newBook: Book;

  try {
    const formData = new FormData(form);
    newBook = createBookFromForm(formData);
  } catch (error) {
    showSaveError(error);
    return;
  }

  if (state.status !== 'success') return;

  try {
    const savedBook = await saveBook(newBook);

    catalog.addBook(savedBook);

    state = {
      status: 'success',
      data: [...state.data, savedBook]
    };

    form.reset();
    render();
  } catch (error) {
    showSaveError(error);
  }
});

// ============================================================
// ФИЛЬТРЫ И ПОИСК
// ============================================================

filterBtn.addEventListener('click', render);
searchInput.addEventListener('input', render);
sortBySelect.addEventListener('change', render);

// ============================================================
// ЗАПУСК
// ============================================================

void startLoading();
