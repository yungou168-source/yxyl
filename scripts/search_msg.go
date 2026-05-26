// Search all shards for a specific message ID
package main

import (
	"encoding/binary"
	"fmt"
	"os"
	"path/filepath"
	"sort"

	"github.com/cockroachdb/pebble/v2"
)

func main() {
	if len(os.Args) < 3 {
		fmt.Fprintf(os.Stderr, "Usage: %s <db_parent_dir> <message_id>\n", os.Args[0])
		os.Exit(1)
	}
	parentDir := os.Args[1]
	messageID := uint64(0)
	if _, err := fmt.Sscanf(os.Args[2], "%d", &messageID); err != nil {
		fmt.Fprintf(os.Stderr, "invalid message_id: %v\n", err)
		os.Exit(1)
	}

	entries, err := os.ReadDir(parentDir)
	if err != nil {
		fmt.Fprintf(os.Stderr, "read dir: %v\n", err)
		os.Exit(1)
	}

	var shardDirs []string
	for _, e := range entries {
		if e.IsDir() && len(e.Name()) >= 6 && e.Name()[:6] == "shard" {
			shardDirs = append(shardDirs, e.Name())
		}
	}
	sort.Strings(shardDirs)

	for _, sd := range shardDirs {
		dbPath := filepath.Join(parentDir, sd)
		db, err := pebble.Open(dbPath, &pebble.Options{ReadOnly: true})
		if err != nil {
			continue
		}
		iter, err := db.NewIter(nil)
		if err != nil {
			db.Close()
			continue
		}

		count := 0
		msgIDBigEndian := make([]byte, 8)
		binary.BigEndian.PutUint64(msgIDBigEndian, messageID)
		// Search for index keys (keyspace 0x16) containing our message ID
		searchPrefix := []byte{0x16}

		for iter.SeekGE(searchPrefix); iter.Valid(); iter.Next() {
			key := iter.Key()
			// We want keys in the message index keyspace that end with our message ID
			// Index key format: keyspace(1) + len(channelKey)(varint) + channelKey + tableID(4) + indexID(2) + messageID(8)
			if len(key) >= 16 && key[0] == 0x16 {
				// Check if key ends with our message ID
				if len(key) >= 8 {
					last8 := key[len(key)-8:]
					if binary.BigEndian.Uint64(last8) == messageID {
						count++
						if count <= 5 {
							fmt.Printf("Found in shard %s: key bytes (hex): %x\n", sd, key)
							fmt.Printf("  key hex: ")
							for i, b := range key {
								fmt.Printf("%02x ", b)
								if i >= 30 {
									fmt.Printf("...")
									break
								}
							}
							fmt.Println()
						}
					}
				}
			}
			// Stop if we've gone past the index keyspace
			if len(key) > 0 && key[0] > 0x16 {
				break
			}
		}
		iter.Close()
		db.Close()
		fmt.Printf("Shard %s: checked, found %d matches for message_id=%d\n", sd, count, messageID)
	}
}
