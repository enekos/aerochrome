local LrApplication = import 'LrApplication'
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
                catalog:addPhoto(path)
            end
        end)
    end

    local summary = string.format('%d photo(s) developed and imported.', #converted)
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
