import { runInNewContext } from 'node:vm';

export interface FakeScript {
  tagName: string;
  src: string;
  async: boolean;
}

export class FakeNode {
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  children: FakeNode[] = [];
  textContent = '';
  src = '';
  alt = '';
  disabled = false;
  onclick?: () => void;
  onerror?: () => void;
  replacedWith?: FakeNode;
  readonly focus = jest.fn();

  constructor(readonly tag: string) {}

  append(...nodes: FakeNode[]): void {
    this.children.push(...nodes);
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }

  replaceWith(node: FakeNode): void {
    this.replacedWith = node;
  }

  find(tag: string): FakeNode | undefined {
    return this.tag === tag ? this : this.children.map((child) => child.find(tag)).find(Boolean);
  }
}

export interface GuardedPageOptions {
  storage?: Map<string, string> | 'blocked' | 'keeps nothing';
  rootText?: string;
  darkMode?: boolean;
  bodyParsed?: boolean;
}

export interface GuardedPage {
  reload: jest.Mock;
  body: FakeNode;
  root: { innerText: string; inert: boolean };
  scripts: FakeScript[];
  failScript: (src: string, isAsync: boolean) => void;
  failImage: () => void;
  finishParsing: () => void;
}

const ORIGIN = 'https://app.test';

function fakeStorage(storage: GuardedPageOptions['storage']): object {
  if (storage === 'blocked') {
    return {
      getItem: () => {
        throw new Error('SecurityError');
      },
    };
  }
  const map = storage instanceof Map ? storage : new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => (storage === 'keeps nothing' ? undefined : map.set(key, value)),
  };
}

export function loadGuardedPage(source: string, options: GuardedPageOptions = {}): GuardedPage {
  const reload = jest.fn();
  const body = new FakeNode('body');
  const root = { innerText: options.rootText ?? '', inert: false };
  const scripts: FakeScript[] = [];
  const listeners = new Map<string, (event: { target: object }) => void>();
  const listen = (type: string, listener: (event: { target: object }) => void): void => {
    listeners.set(type, listener);
  };
  const document = {
    body: options.bodyParsed === false ? undefined : body,
    scripts,
    documentElement: { matches: () => options.darkMode === true },
    createElement: (tag: string) => new FakeNode(tag),
    querySelector: () => root,
    addEventListener: listen,
  };
  runInNewContext(source, {
    document,
    Date,
    setInterval,
    clearInterval,
    location: { origin: ORIGIN, reload },
    sessionStorage: fakeStorage(options.storage),
    addEventListener: listen,
  });
  return {
    reload,
    body,
    root,
    scripts,
    failScript: (src, isAsync) =>
      listeners.get('error')?.({ target: { tagName: 'SCRIPT', src: ORIGIN + src, async: isAsync } }),
    failImage: () => listeners.get('error')?.({ target: { tagName: 'IMG', src: ORIGIN + '/logo.png' } }),
    finishParsing: () => {
      document.body = body;
      listeners.get('DOMContentLoaded')?.({ target: document });
    },
  };
}
