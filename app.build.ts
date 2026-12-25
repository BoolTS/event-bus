import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import type { BuildConfig } from "bun";
import { $, build, Glob } from "bun";

const root = import.meta.dir;
const outdir = `${root}/dist`;

/**
 * With `"type": "module"`, TypeScript `nodenext` consumers can only resolve
 * relative imports that have a file extension. Add them to the declarations,
 * so the source does not have to.
 */
const addDeclarationExtensions = async () => {
    for await (const file of new Glob("**/*.d.ts").scan({
        cwd: outdir,
        absolute: true
    })) {
        const content = await Bun.file(file).text();
        const newContent = content.replace(
            /(from ")(\.{1,2}\/[^"]+)(")/g,
            (_, start: string, path: string, end: string) => {
                const target = resolve(dirname(file), path);

                if (existsSync(`${target}.d.ts`)) {
                    return `${start}${path}.js${end}`;
                }

                if (existsSync(`${target}/index.d.ts`)) {
                    return `${start}${path}/index.js${end}`;
                }

                throw new Error(`Can not resolve "${path}" in ${file}`);
            }
        );

        await Bun.write(file, newContent);
    }
};

await rm(outdir, { recursive: true, force: true });

const commonConfig: BuildConfig = {
    entrypoints: [`${root}/src/index.ts`],
    root: `${root}/src`,
    outdir,
    publicPath: "./src/",
    sourcemap: "external",
    packages: "bundle",
    minify: true
};

await Promise.all([
    build({
        ...commonConfig,
        target: "node",
        format: "cjs",
        naming: "[name].cjs"
    }),
    build({
        ...commonConfig,
        target: "bun",
        format: "esm",
        naming: "[name].mjs"
    })
]);

await $`bun run tsc --emitDeclarationOnly`.cwd(root);
await addDeclarationExtensions();
