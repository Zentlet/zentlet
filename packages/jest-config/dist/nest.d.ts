export declare const nestConfig: {
    readonly collectCoverage: true;
    readonly coverageProvider: 'v8';
    readonly moduleFileExtensions: ["js", "ts", "json"];
    readonly rootDir: 'src';
    readonly testRegex: '.*\\.spec\\.ts$';
    readonly transform: {
        readonly '^.+\\.(t|j)s$': ["@swc/jest", {
            readonly jsc: {
                readonly parser: {
                    readonly syntax: 'typescript';
                    readonly decorators: true;
                };
                readonly transform: {
                    readonly legacyDecorator: true;
                    readonly decoratorMetadata: true;
                };
            };
            readonly module: {
                readonly type: 'commonjs';
            };
        }];
    };
    readonly transformIgnorePatterns: [];
    readonly collectCoverageFrom: ["**/*.(t|j)s"];
    readonly coverageDirectory: '../coverage';
    readonly testEnvironment: 'node';
};
//# sourceMappingURL=nest.d.ts.map