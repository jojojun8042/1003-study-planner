// 계정 삭제. 하나라도 실패하면 거기서 멈추고, 로그인 계정은 맨 마지막에 지워서 다시 시도할 수 있게 한다.
export async function runDeletion({ reauth, deleteLand, deletePush, deletePlan, deleteUser }) {
  await reauth();
  await deleteLand();
  await deletePush();
  await deletePlan();
  await deleteUser();
}

export function deletionMessage(code) {
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '본인 확인 창이 닫혀서 취소했어요. 지워진 것은 없어요.';
  if (code === 'auth/user-mismatch') return '지금 로그인한 것과 같은 계정을 골라 주세요. 지워진 것은 없어요.';
  if (code === 'auth/popup-blocked') return '본인 확인 창이 막혔어요. 브라우저에서 팝업을 허용하고 다시 눌러 주세요.';
  return '계정을 다 지우지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.';
}

// auth, db: lib/firebase.js, A: firebase/auth, F: firebase/firestore
export async function deleteAccount({ auth, db, A, F }) {
  const user = auth.currentUser;
  await runDeletion({
    reauth: () => A.reauthenticateWithPopup(user, new A.GoogleAuthProvider()),
    deleteLand: async () => {
      const res = await fetch('https://texasland.pages.dev/api/delete-account', {
        method: 'POST',
        headers: { authorization: `Bearer ${await user.getIdToken()}`, 'content-type': 'application/json' },
        body: '{}',
      });
      if (!res.ok) throw new Error(`land ${res.status}`);
    },
    deletePush: async () => {
      const mine = await F.getDocs(F.query(F.collection(db, 'pushTokens'), F.where('uid', '==', user.uid)));
      await Promise.all(mine.docs.map((d) => F.deleteDoc(d.ref)));
    },
    deletePlan: () => F.deleteDoc(F.doc(db, 'planners', user.uid)),
    deleteUser: () => A.deleteUser(user),
  });
  for (const key of Object.keys(localStorage)) if (key.startsWith('sp:')) localStorage.removeItem(key);
}
