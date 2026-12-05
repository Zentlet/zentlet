"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.nestConfig = void 0;
const base_1 = require("./base");
const swcOptions = {
    jsc: {
        parser: {
            syntax: 'typescript',
            decorators: true,
        },
        transform: {
            legacyDecorator: true,
            decoratorMetadata: true,
        },
    },
    module: {
        type: 'commonjs',
    },
};
exports.nestConfig = {
    ...base_1.config,
    rootDir: 'src',
    testRegex: '.*\\.spec\\.ts$',
    transform: {
        '^.+\\.(t|j)s$': ['@swc/jest', swcOptions],
    },
    transformIgnorePatterns: [],
    collectCoverageFrom: ['**/*.(t|j)s'],
    coverageDirectory: '../coverage',
    testEnvironment: 'node',
};
