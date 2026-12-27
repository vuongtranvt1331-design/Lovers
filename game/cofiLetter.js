// The upper edge sits in the mouth. Pitch the flap outward so it reads
// from the overhead camera as the walking head turns and bobs.
export function cofiLetter(head, batch) {
  const letter = batch(head, ({ box, ball }) => {
    box(0xe3ad77, 0, -.082, 0, .29, .164, .016);
    box(0xffedc6, 0, -.08, .006, .286, .16, .012);
    for (const side of [-1, 1]) {
      box(0xe6b587, side*.085, -.122, .012, .13, .007, .003, 0, 0, -side*.566);
      box(0xb86b50, side*.07, -.056, .013, .172, .011, .004, 0, 0, side*.62);
      box(0xfff9de, side*.07, -.046, .013, .154, .007, .004, 0, 0, side*.62);
      ball(0xe63768, side*.018, -.091, .019, .025, .045, .014, 0, 0, -side*.72);
    }
    ball(0xffacb9, -.028, -.073, .032, .009, .006, .002, 0, 0, .72);
  });
  letter.name = 'Cofi letter';
  letter.position.set(0, -.072, .199);
  letter.rotation.x = -.48;
  letter.castShadow = false;
  letter.visible = false;
  return letter;
}
