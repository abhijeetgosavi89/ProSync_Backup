import moment from "moment";

export const heroUiDateFormatter = (date) => {
  if (date?.day && date?.month && date?.year) {
    return moment(`${date?.month}-${date?.day}-${date?.year}`).toISOString();
  } else {
    return moment(date).toISOString();
  }
};
