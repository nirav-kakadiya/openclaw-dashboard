#!/bin/bash
# Sync Sanket's upstream commits into our branch
cd /root/openclaw-sessions-dashboard || exit 1

git fetch upstream 2>&1
LOCAL=$(git rev-parse upstream/master@{1} 2>/dev/null || echo "none")
REMOTE=$(git rev-parse upstream/master)

# Check for new commits on upstream
NEW=$(git log main..upstream/master --oneline 2>/dev/null)
if [ -z "$NEW" ]; then
  echo "NO_NEW_COMMITS"
  exit 0
fi

echo "NEW_COMMITS:"
echo "$NEW"

# Try merge upstream into our branch
MERGE_OUTPUT=$(git merge upstream/master -m "merge upstream" 2>&1)
if [ $? -eq 0 ]; then
  git push origin main 2>&1
  echo "MERGED_OK"
else
  git merge --abort 2>&1
  echo "CONFLICT"
  echo "$MERGE_OUTPUT"
fi
