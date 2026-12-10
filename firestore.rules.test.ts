import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));

test('firestore.rules includes global default-deny catch-all and rules_version 2', () => {
  assert.match(rulesText, /^rules_version = '2';/m);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.length >= 12);
  for (const p of paths) {
    const firstSegment = p.split('/').filter(Boolean)[0];
    assert.ok(
      rulesText.includes(`match /${firstSegment}`),
      `Missing match block for collection /${firstSegment}`
    );
  }
});

test('Dirty Dozen security invariants are enforced in firestore.rules', () => {
  // 1. Role escalation guard on user creation
  assert.match(rulesText, /incoming\(\)\.role == 'user' \|\| \(incoming\(\)\.role == 'admin' && isAdmin\(\)\)/);
  // 2. Shadow field guard via hasAll + hasOnly
  assert.match(rulesText, /data\.keys\(\)\.hasAll\(/);
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
  // 3. PII isolation on /users/{userId}/private
  assert.match(rulesText, /match \/private\/\{docId\}[\s\S]*allow get: if \(isOwner\(userId\) \|\| isAdmin\(\)\)/);
  assert.match(rulesText, /match \/private\/\{docId\}[\s\S]*allow list: if false;/);
  // 4. Owner cannot modify their own status or role
  assert.match(rulesText, /incoming\(\)\.role == existing\(\)\.role &&\s*incoming\(\)\.status == existing\(\)\.status/);
  // 5. Email spoofing guard checks email_verified == true
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  // 6. Likes counter bounded to +/- 1
  assert.match(rulesText, /incoming\(\)\.likesCount == existing\(\)\.likesCount \+ 1 \|\|\s*incoming\(\)\.likesCount == existing\(\)\.likesCount - 1/);
  // 7. Story views readable only by viewer or story author
  assert.match(rulesText, /viewerId == request\.auth\.uid \|\|\s*get\(.*\)\.data\.authorId == request\.auth\.uid/);
  // 8. Conversation & messages restricted to participantIds
  assert.match(rulesText, /request\.auth\.uid in existing\(\)\.participantIds/);
  // 9. Admin reports update restricted to isAdmin()
  assert.match(rulesText, /match \/reports\/\{reportId\}[\s\S]*allow update: if isAdmin\(\)/);
  // 10. Bookmarks strictly owner-only
  assert.match(rulesText, /match \/bookmarks\/\{postId\}[\s\S]*allow list: if isOwner\(userId\)/);
});
