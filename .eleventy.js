const { DateTime } = require("luxon");
const markdownIt = require("markdown-it");
const sass = require("sass");
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const nj = require("nunjucks");
const pluginRss = require("@11ty/eleventy-plugin-rss");
const cheerio = require('cheerio');
const { el } = require("date-fns/locale");
const { weeksToDays, monthsInQuarter, isFirstDayOfMonth } = require("date-fns");

module.exports = function (eleventyConfig) {

    eleventyConfig.addFilter('openImagesInNewWindow', (content) => {
        const $ = cheerio.load(content);

        $('img').each((i, img) => {
            const src = $(img).attr('src');
            $(img).wrap(`<a href="${src}" target="_blank"></a>`);
        });

        return $.html();
    });

    eleventyConfig.addTemplateFormats("scss");
    eleventyConfig.addPlugin(pluginRss);
    eleventyConfig.ignores.add("AGENTS.md");
    eleventyConfig.ignores.add("CLAUDE.md");
    eleventyConfig.ignores.add(".agents/");


    // Creates the extension for use
    eleventyConfig.addExtension("scss", {
        outputFileExtension: "css", // optional, default: "html"

        // Eleventy caches compiles by the entry file's content, so a watch
        // rebuild that changed a partial alongside a template could serve stale
        // CSS. There is one small entry file; recompiling it each build is cheap.
        compileOptions: {
            cache: false
        },

        // `compile` is called once per .scss file in the input directory
        compile: async function (inputContent, inputPath) {
            let parsed = path.parse(inputPath);
            let result = sass.compileString(inputContent, {
                loadPaths: [
                    parsed.dir || ".",
                    this.config.dir.includes,
                    "node_modules"
                ]
            });
            this.addDependencies(inputPath, result.loadedUrls);
            // This is the render function, `data` is the full data cascade
            return async (data) => {
                return result.css;
            };
        }
    });

    // img/1min originals (~1.3GB) are not deployed; pages use display/ WebP copies.
    // Plain paths, not a glob, so the dev server's passthrough emulation still works.
    fs.readdirSync("img")
        .filter(name => name !== "1min" && !name.startsWith("."))
        .forEach(name => eleventyConfig.addPassthroughCopy(`img/${name}`));
    eleventyConfig.addPassthroughCopy("display");
    eleventyConfig.addPassthroughCopy("thumbs");
    eleventyConfig.addPassthroughCopy("episode_images");
    eleventyConfig.addPassthroughCopy("snd");
    eleventyConfig.addPassthroughCopy("assets");
    eleventyConfig.addPassthroughCopy("js");
    // ET Book webfonts, referenced by tufte.css relative to style/styles.css
    eleventyConfig.addPassthroughCopy({ "node_modules/tufte-css/et-book": "style/et-book" });

    // Dev server serves passthrough files from source instead of copying ~4GB into _site
    eleventyConfig.setServerPassthroughCopyBehavior("passthrough");

    eleventyConfig.addFilter("readableDate", dateObj => {
        return DateTime.fromJSDate(dateObj, { zone: 'utc' }).toFormat("dd LLL yyyy");
    });

    // https://html.spec.whatwg.org/multipage/common-microsyntaxes.html#valid-date-string
    eleventyConfig.addFilter('htmlDateString', (dateObj) => {
        return DateTime.fromJSDate(dateObj, { zone: 'utc' }).toFormat('yyyy-LL-dd');
    });

    eleventyConfig.addFilter('friendlyDate', (dateObj, format) => {
        return DateTime.fromJSDate(dateObj, { zone: 'utc' }).toFormat(format);
    });

    eleventyConfig.addFilter("thumb", function (string) {
        return string.replace('/img/', '/thumbs/');
    });

    // /main/js/x.js → /main/js/x.js?v=<content hash>. The server caches static
    // files for a year, so the URL must change whenever the file does.
    // For generated files, name the sources to hash instead (files or
    // directories), e.g. '/main/style/styles.css' | hashed('style', '_includes/_styles')
    eleventyConfig.addFilter("hashed", function (url, ...sources) {
        const files = [];
        const collect = p => {
            if (fs.statSync(p).isDirectory()) {
                fs.readdirSync(p).sort().forEach(n => collect(path.join(p, n)));
            } else {
                files.push(p);
            }
        };
        try {
            (sources.length ? sources : [url.replace(/^\/main\//, "")]).forEach(collect);
            const md5 = crypto.createHash("md5");
            files.forEach(f => md5.update(f).update(fs.readFileSync(f)));
            return `${url}?v=${md5.digest("hex").slice(0, 8)}`;
        } catch (e) {
            return url;
        }
    });

    // /img/x/y.png (optionally /main-prefixed) → /display/x/y.webp, made by make_images.sh
    eleventyConfig.addFilter("display", function (string) {
        return String(string || "").replace(
            /^(\/main)?\/img\/(.+)\.(png|jpe?g)$/i, "$1/display/$2.webp");
    });

    // Get the first `n` elements of a collection.
    eleventyConfig.addFilter("head", (array, n) => {
        if (!Array.isArray(array) || array.length === 0) {
            return [];
        }
        if (n < 0) {
            return array.slice(n);
        }

        return array.slice(0, n);
    });

    // Return the smallest number argument
    eleventyConfig.addFilter("min", (...numbers) => {
        return Math.min.apply(null, numbers);
    });

    // Return the smallest number argument
    eleventyConfig.addFilter("itemsByTag", (array, tag) => {
        if (tag && array && array.data && array.data.tags) {
            console.log(tag + ":" + array.data.tags);
        }
        return (array || []).filter(x => x.data.tags.includes(tag));
    });


    // Nunjucks Shortcode
    eleventyConfig.addNunjucksShortcode("audioPlayer", function (track) {
        return nj.render('_includes/audioPlayer.njk', { track: track });
    });

    // Nunjucks Shortcode
    eleventyConfig.addNunjucksShortcode("player", function (track) {
        return nj.render('_includes/player.njk', { track: track });
    });

    // Nunjucks Shortcode
    eleventyConfig.addNunjucksShortcode("abc", function (data) {
        var id = "abc-id-" + Math.random().toString(16).slice(2);
        return nj.render('_includes/abcjs.njk', { data: data, id: id });
    });

    eleventyConfig.addCollection("minutes", function (collectionApi) {
        return collectionApi.getAll().filter(item => {
            if (item.data.tags && item.data.tags.includes('1min') && !item.data.tags.includes('2025.02.break') && !item.data.tags.includes('break') && !item.data.tags.includes('2026.05.break')) {
                return item;
            }
        }).sort((a, b) => a.date - b.date);
    });

    eleventyConfig.addFilter("urlencode", function (value) {
        return encodeURIComponent(value);
    });

    // Customize Markdown library and settings:
    let markdownLibrary = markdownIt({
        html: true,
        linkify: false
    });
    eleventyConfig.setLibrary("md", markdownLibrary);

    // Tags
    eleventyConfig.addCollection('tagList', collection => {
        const tagsSet = new Set();
        collection.getAll().forEach(item => {
            if (!item.data.tags) return;
            item.data.tags.filter(tag => !['posts', 'all', '1min', 'listen', 'blog', '2025.02.break', '2026.05.break', 'repost'].includes(tag)).forEach(tag => tagsSet.add(tag));
        });
        return Array.from(tagsSet).sort();
    });

    // Tags
    eleventyConfig.addCollection('minutesByMonth', collection => {
        const months = new Set();
        let month = new Set();
        let currentMonthKey = null;

        collection.getFilteredByTag("1min").forEach(item => {
            const dt = DateTime.fromJSDate(item.date, { zone: 'utc' });
            const dayOfMonth = parseInt(dt.toFormat('d'));

            // Sunday-first columns: 1 = Sunday ... 7 = Saturday
            let dayOfWeek = parseInt(dt.toFormat('c'));
            if (dayOfWeek == 7) dayOfWeek = 1; else dayOfWeek = dayOfWeek + 1;
            item.dayOfWeek = dayOfWeek;

            // Column of the 1st of this month (same Sunday-first convention)
            let firstDow = parseInt(dt.startOf('month').toFormat('c'));
            if (firstDow == 7) firstDow = 1; else firstDow = firstDow + 1;
            // 0-based calendar week within the month
            const absWeek = Math.floor(((firstDow - 1) + (dayOfMonth - 1)) / 7);

            const monthKey = dt.toFormat('yyyy-MM');
            if (monthKey !== currentMonthKey) {
                currentMonthKey = monthKey;
                month = new Set();
                month.date = item.date;
                month.firstWeek = absWeek; // rows are relative → no leading blank weeks on partial months
                months.add(month);
            }

            // 1-based grid row; interior gaps stay as empty rows, but the month never
            // starts with blank weeks even when its first post isn't in week one.
            item.weekRow = absWeek - month.firstWeek + 1;
            month.add(item);
        });

        return Array.from(months).sort((a, b) => b.date - a.date);
    });

    return {
        // Control which files Eleventy will process
        // e.g.: *.md, *.njk, *.html, *.liquid
        templateFormats: [
            "md",
            "njk",
            "html",
            "liquid"
        ],

        // Pre-process *.md files with: (default: `liquid`)
        markdownTemplateEngine: "njk",

        // Pre-process *.html files with: (default: `liquid`)
        htmlTemplateEngine: "njk",

        pathPrefix: "/main/"
    };
};
