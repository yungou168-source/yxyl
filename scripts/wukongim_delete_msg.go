// PebbleMsgDeleter deletes a specific message from WuKongIM PebbleDB
// Usage: go run delete_msg.go <db_path> <channel_type> <channel_id> <message_id>
package main

import (
	"fmt"
	"log"
	"os"

	"github.com/WuKongIM/WuKongIM/pkg/channel"
	"github.com/WuKongIM/WuKongIM/pkg/channel/store"
)

func main() {
	if len(os.Args) != 5 {
		fmt.Fprintf(os.Stderr, "Usage: %s <db_path> <channel_type> <channel_id> <message_id>\n", os.Args[0])
		fmt.Fprintln(os.Stderr, "Example: wukongim_delete_msg /home/tangsengdaodao/wukongim/data/db/wukongimdb 2 235210323e5a4b1ab2b15c5a76507044 2059183858934255616")
		os.Exit(1)
	}

	dbPath := os.Args[1]
	channelType := uint8(0)
	if _, err := fmt.Sscanf(os.Args[2], "%d", &channelType); err != nil {
		log.Fatalf("invalid channel_type: %v", err)
	}
	channelID := os.Args[3]
	messageID := uint64(0)
	if _, err := fmt.Sscanf(os.Args[4], "%d", &messageID); err != nil {
		log.Fatalf("invalid message_id: %v", err)
	}

	// Open the Pebble DB engine
	engine, err := store.Open(dbPath)
	if err != nil {
		log.Fatalf("open pebble db: %v", err)
	}
	defer engine.Close()

	// Build channel key and ID
	chKey := channel.ChannelKey(fmt.Sprintf("channel/%d/%s", channelType, channelID))
	chID := channel.ChannelID{ID: channelID, Type: channelType}

	// Open the store for this channel
	st := engine.ForChannel(chKey, chID)
	if st == nil {
		log.Fatalf("failed to open store for channel %s", chKey)
	}

	// Look up message_seq by message_id
	msg, ok, err := st.GetMessageByMessageID(messageID)
	if err != nil {
		log.Fatalf("lookup message_id %d: %v", messageID, err)
	}
	if !ok {
		fmt.Printf("Message %d not found in channel %s\n", messageID, chKey)
		os.Exit(0)
	}

	fmt.Printf("Found message: message_id=%d, message_seq=%d in channel %s\n", messageID, msg.MessageSeq, chKey)

	// Set retention boundary then trim
	err = st.AdoptRetentionBoundary(nil, msg.MessageSeq, "delete-tool")
	if err != nil {
		log.Fatalf("AdoptRetentionBoundary: %v", err)
	}

	err = st.TrimMessagesThrough(nil, msg.MessageSeq)
	if err != nil {
		log.Fatalf("TrimMessagesThrough: %v", err)
	}

	// Verify deletion
	_, ok2, _ := st.GetMessageByMessageID(messageID)
	if ok2 {
		fmt.Printf("WARNING: Message still found after deletion attempt!\n")
		os.Exit(1)
	}

	fmt.Printf("Successfully deleted message_id=%d (seq=%d) from channel %s\n", messageID, msg.MessageSeq, chKey)
}
