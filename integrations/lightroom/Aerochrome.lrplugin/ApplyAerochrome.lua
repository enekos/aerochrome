local LrApplication = import 'LrApplication'
local LrBinding = import 'LrBinding'
local LrFunctionContext = import 'LrFunctionContext'
local LrPrefs = import 'LrPrefs'
local LrView = import 'LrView'
local LrDialogs = import 'LrDialogs'
local LrFileUtils = import 'LrFileUtils'
local LrPathUtils = import 'LrPathUtils'
local LrSystemInfo = import 'LrSystemInfo'
local LrTasks = import 'LrTasks'

local SUPPORTED = {
    jpg = true,
    jpeg = true,
    png = true,
    webp = true,
    gif = true,
    bmp = true,
    qoi = true,
    ppm = true,
}

local function shellQuote(path)
    if WIN_ENV then
        -- Windows file names cannot contain a double quote.
        return '"' .. path .. '"'
    end
    return '"' .. path:gsub('([\\"$`])', '\\%1') .. '"'
end

local function usableBinary(name)
    local path = LrPathUtils.child(LrPathUtils.child(_PLUGIN.path, 'bin'), name)
    if not LrFileUtils.exists(path) then
        return nil
    end
    if not WIN_ENV then
        -- Some zip extractors do not preserve the executable bit.
        LrTasks.execute('chmod +x ' .. shellQuote(path))
    end
    return path
end

local function bundledBinary()
    if WIN_ENV then
        return usableBinary('aerochrome-windows-x86_64.exe')
    end

    -- Release plug-ins contain one binary. Checking both names also supports
    -- manually assembled plug-ins without relying on shell command output.
    local architecture = LrSystemInfo.architecture()
    if architecture == 'arm64' or architecture == 'aarch64' then
        return usableBinary('aerochrome-macos-arm64') or usableBinary('aerochrome-macos-x86_64')
    end
    return usableBinary('aerochrome-macos-x86_64') or usableBinary('aerochrome-macos-arm64')
end

local function outputPath(source, outputDir)
    local leaf = LrPathUtils.leafName(source)
    local stem = leaf:gsub('%.[^%.]+$', '')
    local extension = LrPathUtils.extension(source):lower()
    local outputExtension = (extension == 'jpg' or extension == 'jpeg') and 'jpg' or 'png'
    return LrPathUtils.child(outputDir, stem .. '-aero.' .. outputExtension)
end

local function chooseSettings(context)
    local f = LrView.osFactory()
    local prefs = LrPrefs.prefsForPlugin()
    local values = LrBinding.makePropertyTable(context)
    local defaults = { hue = 0, glow = 0, strength = 100, threshold = 42, saturation = 6, sky = 0, pop = 60 }
    for key, value in pairs(defaults) do values[key] = prefs[key] or value end

    local function slider(key, title, low, high)
        return f:row {
            spacing = f:control_spacing(),
            f:static_text { title = title, width_in_chars = 20 },
            f:slider { value = LrView.bind(key), min = low, max = high, integral = true, width = 190 },
            f:static_text { title = LrView.bind(key), width_in_chars = 5, alignment = 'right' },
        }
    end
    local function look(title, changes)
        return f:push_button {
            title = title,
            action = function()
                for key, value in pairs(defaults) do values[key] = changes[key] or value end
            end,
        }
    end

    local contents = f:column {
        bind_to_object = values,
        spacing = f:control_spacing(),
        f:row {
            spacing = f:control_spacing(),
            look('Classic', {}),
            look('Scarlet', { hue = -78, glow = 12, sky = 15 }),
            look('Magenta', { hue = 72, glow = 20, threshold = 40, sky = 30 }),
            look('Soft', { strength = 70, pop = 20, glow = -12, saturation = 12, sky = -25 }),
        },
        slider('hue', 'Red to magenta', -100, 100),
        slider('pop', 'Color pop', 0, 100),
        slider('glow', 'Foliage glow', -100, 100),
        slider('strength', 'Film strength', 0, 100),
        slider('threshold', 'Green threshold', 20, 100),
        slider('saturation', 'Min. saturation', 0, 65),
        slider('sky', 'Sky depth', -100, 100),
        f:static_text { title = 'Lower the threshold to include yellow leaves.' },
        f:static_text { title = 'Raise minimum saturation to leave muted colors alone.' },
    }
    if LrDialogs.presentModalDialog { title = 'Apply Aerochrome', contents = contents, actionVerb = 'Apply' } ~= 'ok' then
        return nil
    end
    for key in pairs(defaults) do prefs[key] = values[key] end
    return string.format(' --hue %d --glow %d --strength %d --threshold %d --saturation %d --sky %d --pop %d',
        values.hue, values.glow, values.strength, values.threshold, values.saturation, values.sky, values.pop)
end

LrTasks.startAsyncTask(function()
    local catalog = LrApplication.activeCatalog()
    local photos = catalog:getTargetPhotos()

    if #photos == 0 then
        LrDialogs.message('Aerochrome', 'Select one or more photos first.')
        return
    end

    -- A bundled binary is used first, so no compiler or separate CLI install is
    -- needed. Falling back to PATH also supports manually installed binaries.
    local binary = bundledBinary()
    local command = binary and shellQuote(binary) or 'aerochrome'
    if not binary then
        local status = LrTasks.execute('aerochrome -h')
        if status ~= 0 then
            LrDialogs.message(
                'Aerochrome',
                'The Aerochrome engine is missing. Reinstall the plug-in from the release zip, or install the aerochrome command and add it to your PATH.'
            )
            return
        end
    end

    local options = LrFunctionContext.callWithContext('aerochromeSettings', chooseSettings)
    if not options then return end
    command = command .. options

    local converted = {}
    local seen = {}
    local unsupported = 0
    local missing = 0
    local failed = 0

    for _, photo in ipairs(photos) do
        local source = photo:getRawMetadata('path')
        local extension = LrPathUtils.extension(source):lower()

        if seen[source] then
            -- Virtual copies of the same file need only one conversion.
        elseif not SUPPORTED[extension] then
            unsupported = unsupported + 1
        elseif not LrFileUtils.exists(source) then
            missing = missing + 1
        else
            seen[source] = true
            local outputDir = LrPathUtils.child(LrPathUtils.parent(source), 'aerochrome')
            LrFileUtils.createAllDirectories(outputDir)

            local cmd = command .. ' -f -o ' .. shellQuote(outputDir) .. ' ' .. shellQuote(source)
            local status = LrTasks.execute(cmd)
            local result = outputPath(source, outputDir)

            if status == 0 and LrFileUtils.exists(result) then
                converted[#converted + 1] = result
            else
                failed = failed + 1
            end
        end
    end

    if #converted > 0 then
        catalog:withWriteAccessDo('Import Aerochrome photos', function()
            for _, path in ipairs(converted) do
                if not catalog:findPhotoByPath(path) then catalog:addPhoto(path) end
            end
        end)
    end

    local summary = string.format('%d photo(s) converted.', #converted)
    local notes = {}
    if unsupported > 0 then
        notes[#notes + 1] = string.format('%d unsupported (RAW is not supported)', unsupported)
    end
    if missing > 0 then
        notes[#notes + 1] = string.format('%d missing from disk', missing)
    end
    if failed > 0 then
        notes[#notes + 1] = string.format('%d failed', failed)
    end
    if #notes > 0 then
        summary = summary .. '\n\nSkipped: ' .. table.concat(notes, ', ') .. '.'
    end
    summary = summary .. '\n\nResults are in the aerochrome folder next to the originals.'
    LrDialogs.message('Aerochrome', summary)
end)
