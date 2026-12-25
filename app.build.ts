import { rm } from "node:fs/promises";

import { build } from "bun";

(async () => {
    const currentDir = import.meta.dir;

    await rm(`${currentDir}/dist`, { recursive: true, force: true });

    await build({
        entrypoints: [`${currentDir}/src/index.ts`],
        root: `${currentDir}/src`,
        outdir: `${currentDir}/dist`,
        publicPath: "./src/",
        sourcemap: "external",
        target: "bun",
        format: "esm",
        packages: "bundle",
        minify: true
    });
})();
