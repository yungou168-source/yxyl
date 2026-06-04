// Find which shard contains a message by its message_id
package main

import (
	"encoding/binary"
	"encoding/base64"
	"fmt"
	"os"
	"path/filepath"
	"sort"

	"github.com/cockroachdb/pebble/v2"
)

func encodeChannelKey(channelID string, channelType uint8) string {
	return "channel/" + fmt.Sprintf("%d", channelType) + "/" + base64.StdEncoding.EncodeToString([]byte(channelID))
}

func main() {
	if len(os.Args) < 3 {
		fmt.Fprintf(os.Stderr, "Usage: %s <db_parent_dir> <channel_type> <channel_id> <message_id>\n", os.Args[0])
		fmt.Fprintf(os.Stderr, "Example: %s /home/tangsengdaodao/wukongim/data/db/wukongimdb 2 235210323e5a4b1ab2b15c5a76507044 2059183858934255616\n", os.Args[0])
		os.Exit(1)
	}
	parentDir := os.Args[1]
	channelType := uint8(0)
	if _, err := fmt.Sscanf(os.Args[2], "%d", &channelType); err != nil {
		fmt.Fprintf(os.Stderr, "invalid channel_type: %v\n", err)
		os.Exit(1)
	}
	channelID := os.Args[3]
	messageID := uint64(0)
	if _, err := fmt.Sscanf(os.Args[4], "%d", &messageID); err != nil {
		fmt.Fprintf(os.Stderr, "invalid message_id: %v\n", err)
		os.Exit(1)
	}

	chKey := encodeChannelKey(channelID, channelType)
	fmt.Printf("Searching for channel key: %s\n", chKey)
	fmt.Printf("Message ID: %d\n", messageID)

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

		// Scan for message index keys matching our message_id
		// Format: keyspace(1) + len(key)(varint) + key + tableID(4) + indexID(2) + messageID(8)
		// We need to scan keyspace 0x16 (table index)
		prefix := []byte{0x16}
		
		iter, err := db.NewIter(&pebble.IterOptions{
			LowerBound: prefix,
			UpperBound: []byte{0x17},
		})
		if err != nil {
			db.Close()
			continue
		}

		count := 0
		msgIDBE := make([]byte, 8)
		binary.BigEndian.PutUint64(msgIDBE, messageID)

		for iter.SeekGE(prefix); iter.Valid(); iter.Next() {
			key := iter.Key()
			if len(key) < 16 {
				continue
			}
			// Check if last 8 bytes match our message ID
			if len(key) >= 8 {
				last8 := key[len(key)-8:]
				if binary.BigEndian.Uint64(last8) == messageID {
					count++
					if count == 1 {
						fmt.Printf("\n=== FOUND in shard %s ===\n", sd)
						fmt.Printf("Full key (hex): % x\n", key)
						
						// Parse the key to find channel key
						// keyspace(1) + len(key)(varint) + key bytes + tableID(4) + indexID(2) + messageID(8)
						// We need to find where the channel key part ends
						// First byte is keyspace, then varint for length, then the channel key bytes
						// Then 4 bytes tableID + 2 bytes indexID + 8 bytes messageID
						// The channel key is the variable-length middle part
						// But we need to parse the varint to know where it starts
						fmt.Printf("Key length: %d\n", len(key))
						fmt.Printf("Last 8 bytes (messageID): % x -> %d\n", last8, binary.BigEndian.Uint64(last8))
						
						// Try to decode the channel key portion
						// key[0] = 0x16 (keyspace)
						// remaining: len(key)-1 bytes
						// varint at key[1] is the channel key length
						if len(key) > 1 {
							// Parse varint
							length := int(key[1])
							if length > 0 && len(key) > 1+length+4+2+8 {
								channelKeyBytes := key[2 : 2+length]
								fmt.Printf("Channel key bytes: %s\n", string(channelKeyBytes))
								fmt.Printf("Channel key (raw): %s\n", channelKeyBytes)
								
								// Verify it's our channel
								expectedChKey := []byte(chKey)
								if string(channelKeyBytes) == string(expectedChKey) {
									fmt.Printf("MATCH! Channel key matches expected: %s\n", chKey)
								} else {
									fmt.Printf("Channel key does NOT match expected %s\n", chKey)
									fmt.Printf("  Found: %s\n", string(channelKeyBytes))
								}
							}
						}
						
						value := iter.Value()
						if len(value) >= 8 {
							seq := binary.BigEndian.Uint64(value)
							fmt.Printf("Message Seq from index: %d\n", seq)
						}
					}
				}
			}
		}
		iter.Close()
		db.Close()
		if count > 0 {
			fmt.Printf("Total matches in shard %s: %d\n", sd, count)
		}
	}
}
