// Booking price rules — ONE source of truth, used by the server (Node) and the browser (/js/pricing.js).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WahhPricing = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULT_PRICES = { individual: 299, couple: 499, family: 999, familySize: 5 };
  var MAX_PEOPLE = 50;
  var MAX_COUPLES = 25;
  // The four Individual / Group options. Boys and girls are never mixed in one of these bookings.
  var INDIVIDUAL = {
    single_boy: { label: 'Individual / Group Entry – Single Boy', gender: 'm', single: true },
    single_girl: { label: 'Individual / Group Entry – Single Girl', gender: 'f', single: true },
    boys_group: { label: 'Individual / Group Entry – Only Boys Group', gender: 'm', single: false },
    girls_group: { label: 'Individual / Group Entry – Only Girls Group', gender: 'f', single: false },
  };
  var LABELS = {
    single_boy: INDIVIDUAL.single_boy.label,
    single_girl: INDIVIDUAL.single_girl.label,
    boys_group: INDIVIDUAL.boys_group.label,
    girls_group: INDIVIDUAL.girls_group.label,
    couple: 'Couple Entry',
    family: 'Family Entry',
    family_custom: 'Custom Family Booking (more than 5 members)',
  };
  // Shown for records saved by an earlier version of the site; no longer accepted for new bookings.
  var LEGACY_LABELS = { individual: 'Individual / Group Entry (mixed – earlier version)' };

  var inr = function (n) { return '₹' + Number(n).toLocaleString('en-IN'); };
  var toInt = function (v) {
    if (v === '' || v === null || v === undefined) return NaN;
    var n = Number(v);
    return Number.isInteger(n) ? n : NaN;
  };

  /**
   * calculate({ category, males, females, couples, members }, prices)
   * -> { ok, errors{}, category, label, males, females, participants, couples, amount|null, breakdown, custom }
   * Server ignores any price sent by the browser and always recalculates here.
   */
  function calculate(input, prices) {
    var p = Object.assign({}, DEFAULT_PRICES, prices || {});
    var size = p.familySize || 5;
    var cat = String((input && input.category) || '');
    var errors = {};
    var res = { ok: false, errors: errors, category: cat, label: LABELS[cat] || '', males: 0, females: 0, participants: 0, couples: null, amount: null, breakdown: '', custom: false };

    if (!LABELS[cat]) { errors.category = 'Please choose a booking category.'; return res; }

    if (INDIVIDUAL[cat]) {
      var opt = INDIVIDUAL[cat];
      // Only the number of participants is asked. Single = exactly 1, group = 2 or more, all of one gender.
      var n = opt.single && (input.participants === undefined || input.participants === null || input.participants === '') ? 1 : toInt(input.participants);
      if (opt.single && n !== 1) errors.participants = (cat === 'single_boy' ? 'Single Boy' : 'Single Girl') + ' is for 1 person. For more people, choose ' + (opt.gender === 'm' ? 'Only Boys Group.' : 'Only Girls Group.');
      else if (!opt.single && (isNaN(n) || n < 2 || n > MAX_PEOPLE)) errors.participants = (isNaN(n) || n < 2)
        ? 'A group needs at least 2 people. For 1 person, choose ' + (opt.gender === 'm' ? 'Single Boy.' : 'Single Girl.')
        : 'Maximum ' + MAX_PEOPLE + ' people per booking. For bigger groups, please send a message.';
      // Mixing boys and girls is not allowed here: any count of the other gender is rejected.
      var other = opt.gender === 'm' ? toInt(input.females) : toInt(input.males);
      if (!isNaN(other) && other > 0) errors.participants = 'Boys and girls cannot be mixed in Individual / Group bookings. Please make separate bookings, or choose Couple / Family Entry.';
      if (!errors.participants) {
        res.males = opt.gender === 'm' ? n : 0; res.females = opt.gender === 'f' ? n : 0; res.participants = n;
        res.amount = n * p.individual;
        res.breakdown = n + (n === 1 ? ' person' : ' people') + ' × ' + inr(p.individual) + ' = ' + inr(res.amount);
      }
    }

    if (cat === 'couple') {
      var c = toInt(input.couples);
      if (isNaN(c) || c < 1 || c > MAX_COUPLES) errors.couples = 'Choose between 1 and ' + MAX_COUPLES + ' couples.';
      else {
        // A couple is always exactly 1 male + 1 female; only the number of couples is asked.
        res.couples = c; res.males = c; res.females = c; res.participants = c * 2;
        res.amount = c * p.couple;
        res.breakdown = c + (c === 1 ? ' couple' : ' couples') + ' (' + c + 'M + ' + c + 'F) × ' + inr(p.couple) + ' = ' + inr(res.amount);
      }
    }

    if (cat === 'family') {
      var fm = toInt(input.males), ff = toInt(input.females);
      if (isNaN(fm) || fm < 0 || fm > size) errors.males = 'Enter a valid number of male members.';
      if (isNaN(ff) || ff < 0 || ff > size) errors.females = 'Enter a valid number of female members.';
      if (!errors.males && !errors.females) {
        res.males = fm; res.females = ff; res.participants = fm + ff;
        if (fm + ff !== size) errors.participants = 'Family Entry is for exactly ' + size + ' members. You have selected ' + (fm + ff) + '. For more than ' + size + ' members, choose "More than ' + size + ' members".';
        else if (ff < 1) errors.females = 'Family Entry needs at least 1 female member. An all-male group of ' + size + ' can book Only Boys Group (Individual / Group Entry).';
        res.amount = p.family;
        res.breakdown = 'Family package (' + size + ' members) = ' + inr(p.family);
      }
    }

    if (cat === 'family_custom') {
      var total = toInt(input.members), cm = toInt(input.males), cf = toInt(input.females);
      res.custom = true;
      if (isNaN(total) || total <= size || total > MAX_PEOPLE) errors.members = 'Custom family booking is for ' + (size + 1) + '–' + MAX_PEOPLE + ' members.';
      if (isNaN(cm) || cm < 0 || cm > MAX_PEOPLE) errors.males = 'Enter a valid number of male members.';
      if (isNaN(cf) || cf < 0 || cf > MAX_PEOPLE) errors.females = 'Enter a valid number of female members.';
      if (!errors.members && !errors.males && !errors.females && cm + cf !== total)
        errors.participants = 'Male (' + cm + ') + female (' + cf + ') members must add up to the total of ' + total + '.';
      res.males = isNaN(cm) ? 0 : cm; res.females = isNaN(cf) ? 0 : cf; res.participants = isNaN(total) ? 0 : total;
      res.amount = null;
      res.breakdown = 'Custom family price: quotation on WhatsApp';
    }

    res.ok = Object.keys(errors).length === 0;
    return res;
  }

  return { calculate: calculate, DEFAULT_PRICES: DEFAULT_PRICES, LABELS: LABELS, LEGACY_LABELS: LEGACY_LABELS, INDIVIDUAL: INDIVIDUAL, inr: inr, MAX_PEOPLE: MAX_PEOPLE, MAX_COUPLES: MAX_COUPLES };
});
