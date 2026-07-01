
import struct, json, os, hashlib

CWD = os.getcwd()
OLD_ASAR = os.path.join(CWD, 'dist', 'win-unpacked', 'resources', 'app.asar')
NEW_BUILD_DIR = os.path.join(CWD, 'build', 'static', 'js')
OUT_ASAR = os.path.join(CWD, 'dist', 'win-unpacked', 'resources', 'app.asar.new')

REPLACEMENTS = {
    'build/static/js/main.63f99627.js': os.path.join(NEW_BUILD_DIR, 'main.9266b17d.js'),
    'build/static/js/main.63f99627.js.map': os.path.join(NEW_BUILD_DIR, 'main.9266b17d.js.map'),
}

def align_int(i, alignment):
    return (i + alignment - 1) & ~(alignment - 1)

print('Reading old asar...')
with open(OLD_ASAR, 'rb') as f:
    old_data = f.read()
print('Old asar size: %d bytes' % len(old_data))

# --- Parse old asar using Electron asar format ---
# 16-byte header: 4x uint32 (data_size, header_size, header_object_size, header_string_size)
data_size, header_size, header_object_size, header_string_size = struct.unpack('<4I', old_data[:16])
print('Header: data_size=%d, header_size=%d, header_object_size=%d, header_string_size=%d' % (
    data_size, header_size, header_object_size, header_string_size))

header_json_bytes = old_data[16:16+header_string_size]
header_json = header_json_bytes.decode('utf-8')
header = json.loads(header_json)
print('Header files keys (first 5):', list(header.get('files', {}).keys())[:5])

# Parse all files into a flat dict
def parse_node(node, path_prefix='', files_dict=None):
    if files_dict is None:
        files_dict = {}
    if path_prefix:
        p = path_prefix + '/' + node.get('name', '')
    else:
        p = node.get('name', '')
    if 'files' in node:
        for child in node['files']:
            parse_node(child, p, files_dict)
    else:
        files_dict[p] = node
    return files_dict

file_table = parse_node({'name':'','files':list(header.get('files', {}).values())})
print('Total files in asar: %d' % len(file_table))

# Check replacements
for old_path in REPLACEMENTS:
    if old_path in file_table:
        print('FOUND: %s -> size=%s offset=%s' % (old_path, file_table[old_path].get('size'), file_table[old_path].get('offset')))
    else:
        print('NOT FOUND: %s' % old_path)
        for k in file_table:
            if 'main.63f99627' in k:
                print('  Partial match: %s' % k)

# Data section starts at 8 + header_size
data_start = 8 + header_size
print('Data section starts at: %d' % data_start)

# Extract all file data from old asar
file_data = {}
for path, info in file_table.items():
    if info.get('type') == 'directory':
        continue
    if 'offset' in info and 'size' in info:
        offset = data_start + int(info['offset'])
        size = int(info['size'])
        file_data[path] = old_data[offset:offset+size]
        print('Extracted: %s (offset=%d, size=%d)' % (path, offset, size))
    elif 'link' in info:
        file_data[path] = info['link'].encode('utf-8')
        print('Extracted link: %s -> %s' % (path, info['link']))
    else:
        print('Unknown entry: %s -> %s' % (path, info))

print('Extracted %d files from old asar' % len(file_data))

# Apply replacements
for old_path, new_file in REPLACEMENTS.items():
    if os.path.exists(new_file):
        with open(new_file, 'rb') as f:
            new_content = f.read()
        file_data[old_path] = new_content
        print('Replaced: %s with new content (size=%d)' % (old_path, len(new_content)))
    else:
        print('ERROR: Replacement file not found: %s' % new_file)

print('Done step1 - parsing complete.')
