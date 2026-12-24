// Minimal types for js-yaml 4 (the package ships none; @types/js-yaml is not installed).
declare module 'js-yaml' {
  export interface LoadOptions {
    filename?: string;
    json?: boolean;
  }
  export function load(str: string, opts?: LoadOptions): unknown;
  export class YAMLException extends Error {
    reason: string;
    mark?: { line: number; column: number; position: number };
  }
}
