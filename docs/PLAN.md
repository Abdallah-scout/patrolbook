# PatrolBook: plan

**For whom:** the leaders of one scout group, at a camp where the phone signal is bad or missing.

**Not new:** attendance that works offline exists (Scout Camp, Scoutworks, Online Scout Manager, TroopWebHost).

**What is different here, and must be proven by tests:**
1. Leaders' phones exchange changes **with each other** without internet, through a shared file or QR codes.
   A hub on the camp's Wi-Fi was the first idea and was dropped after a test in Chrome on 2026-12-17: a page from
   `http://192.168.x.x` gets no offline mode and no encryption, and an installed (https) app may not call such an address.
2. Two leaders can edit the same child offline. Nothing that matters for safety disappears silently: if two allergy notes
   disagree, both stay visible until a leader decides. Ordinary fields use "the latest wins".
3. Access rules hold even on a modified phone: every change is signed, and medical notes are encrypted for leaders only.

## Data
Every change is a signed operation in an append-only log. It carries its device, a counter, the time, a link to the
device's previous operation, and what the device had already seen (highest counter per device). The state is a pure
function of the **set** of operations, so order, repeats and delays cannot matter.

"B knew about A" beats any clock. Time only decides between changes that did not know about each other, so a phone with a
wrong clock cannot win against someone who saw its change and corrected it.

| Kind of field | Rule | Used for |
|---|---|---|
| latest | newest of the changes that did not know each other; the app can show that people disagreed | name, patrol, programme, attendance |
| keep both | all of them stay until someone who saw them decides | allergies, medicine, emergency contact |
| removal | hides only what its author had seen; an unseen edit brings the entry back | members, sessions |

## Sync
Two devices swap "highest counter per device" and send what is missing. An operation waits until everything its author had
seen has arrived. The same bundle goes into a file, a series of QR codes or a server.

## Roles
One device starts the group and is the only one that adds, changes or removes devices. This avoids two leaders removing
each other at the same moment. Price: its key needs a backup.
Leader: everything else. Assistant: attendance, programme and the solar list; sees that a medical note exists, not its text.
After a device is removed, only the changes that the group's owner had already received from it still count.

Files and codes are encrypted for the devices that are in the group at that moment, as far as the sender knows. The
invitation holds only the group's identity, no secret. A change of several fields is stored completely or not at all.

Known limits: without the owner's key nobody can be let in or removed. A removal works on each phone from the moment that phone
hears of it: until then its files still open on the removed device, and its leader's new medical notes still use the old key. After a
recovery the owner must collect copies from all leaders before writing: if the newest changes are missing, their numbers are used
twice and the copies split. A removed or demoted leader can still read the notes they
already had. A leader with a changed app can publish what they know anyway, in any form. When two people edit an ordinary
field without knowing about each other, a phone whose clock is far ahead wins until someone corrects it. A device that signs two different changes with the same number splits the group's copies; this is noticed
when both meet and has to be solved by removing that device. Ordinary text fields are readable by every device of the
group, so a medical remark typed into a programme note is not protected.

## Privacy
Children's data: names and only what a camp needs. No photos, no location, no account with a third party. Made-up people in
every demo and test.

## Order of work
1. Core: log, merge, roles, sync, with property tests (any order, repeats, cut connections). **No interface yet.**
2. Storage on the phone, file and QR exchange. 3. Interface: members, attendance, programme, conflicts. 4. Solar planner for the camp:
   panel and battery size from monthly sunshine, checked against PVGIS. 5. Two real browsers offline, then release.
