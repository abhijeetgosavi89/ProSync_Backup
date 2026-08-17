/* eslint-disable @typescript-eslint/no-unused-vars */
import React, { useEffect, useState } from "react";
import { Spinner } from "@heroui/react";
import { useSelector } from "react-redux";
import { PostCall } from "@/app/assets/apicall";
import moment from "moment";
import { HotTable } from "@handsontable/react";
import "handsontable/dist/handsontable.full.css";
import { ExcelLoading } from "@/app/assets/SkletonLoaders";

function CalculationModule() {
  const user = useSelector((state) => state.user.user);
  const [data, setData] = useState([]);
  const [totalCalculationData, setTotalCalculationData] = useState([]);

  const [devdata, setDevData] = useState([]);
  const [devTotalCalculationData, setDevTotalCalculationData] = useState([]);
  const [loading, setLoading] = useState(false);
  const darkMode = useSelector((state) => state.user.darkMode);
  const [trainData, setTrainData] = useState([]);
  const [trainTotalCalculationData, setTrainTotalCalculationData] = useState(
    [],
  );

  const [liveMonths, setLiveMonths] = useState({
    startingMonth: 0,
    endingMonth: 0,
  });

  const [devMonths, setDevMonths] = useState({
    startingMonth: 0,
    endingMonth: 0,
  });

  const [trainMonths, setTrainMonths] = useState({
    startingMonth: 0,
    endingMonth: 0,
  });

  useEffect(() => {
    getLiveCalculationData();
    getDevlopementCalculationData();
    getTrainingCalculationData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getLiveCalculationData = async () => {
    setLoading(true);
    try {
      const res = await PostCall("live-total-working-hours", {}, user.token);
      if (res.status === 200) {
        let data = res?.data?.report[0];
        if (res?.data?.report?.length > 0) {
          setData(data);
          setTotalCalculationData(data?.totalHoursByDate);
          const result = getOverallStartEndMonth(data.totalHoursByDate);
          setLiveMonths(result);
        }
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const getDevlopementCalculationData = async () => {
    setLoading(true);
    try {
      const res = await PostCall(
        "developement-task-calculation",
        {},
        user.token,
      );
      if (res.status === 200) {
        let data = res?.data?.calculation[0];
        if (res?.data?.calculation?.length > 0) {
          setDevData(data);
          setDevTotalCalculationData(data?.totalHoursByDate);
          const result = getOverallStartEndMonth(data.totalHoursByDate);
          setDevMonths(result);
        }
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const getTrainingCalculationData = async () => {
    setLoading(true);
    try {
      const res = await PostCall("training-task-calculation", {}, user.token);
      if (res.status === 200) {
        let data = res?.data?.calculation[0];
        if (res?.data?.calculation?.length > 0) {
          setTrainData(data);
          setTrainTotalCalculationData(data?.totalHoursByDate);
          const result = getOverallStartEndMonth(data.totalHoursByDate);
          setTrainMonths(result);
        }
      }
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const getOverallStartEndMonth = (totalHoursByDate) => {
    const months = totalHoursByDate.map((item) =>
      moment(item.date).format("YYYY-MM-DD"),
    );

    const startingMonth = months.sort()[0];
    const endingMonth = months.sort().reverse()[0];

    return {
      startingMonth,
      endingMonth,
    };
  };

  const prepareMergedData = () => {
    const minStartMonth = moment.min(
      moment(liveMonths.startingMonth),
      moment(devMonths.startingMonth),
      moment(trainMonths.startingMonth),
    );

    const maxEndMonth = moment.max(
      moment(liveMonths.endingMonth),
      moment(devMonths.endingMonth),
      moment(trainMonths.endingMonth),
    );

    let allDates = [];
    let currentDate = minStartMonth.clone();
    while (currentDate.isSameOrBefore(maxEndMonth)) {
      allDates.push(currentDate.format("YYYY-MM-DD"));
      currentDate.add(1, "days");
    }

    const formattedHeaderDates = allDates.map((date) =>
      moment(date).format("DD-MMM"),
    );

    const hotData = [];

    // Header row
    hotData.push(["Department/Client/Total", ...formattedHeaderDates]);

    // Live Task Data
    data?.departmentHoursByDate?.forEach((department) => {
      const departmentData = allDates.map((date) => {
        const dayData = department.dates.find((d) => d.date === date);
        return dayData
          ? Number(dayData.qcHours) + Number(dayData.draftingHours)
          : 0;
      });
      hotData.push([department.department, ...departmentData]);
    });

    hotData.push([
      "Total Drafting Hours (Live)",
      ...allDates.map((date) => {
        const match = totalCalculationData.find(
          (item) => moment(item.date).format("YYYY-MM-DD") === date,
        );
        return match ? match.totalDraftingHours : "0";
      }),
    ]);

    hotData.push([
      "Total QC Hours (Live)",
      ...allDates.map((date) => {
        const match = totalCalculationData.find(
          (item) => moment(item.date).format("YYYY-MM-DD") === date,
        );
        return match ? match.totalQcHours : "0";
      }),
    ]);

    hotData.push(Array(formattedHeaderDates.length + 1).fill("")); // Gap

    // Development Task Data
    devdata?.ClientHoursByDate?.forEach((client) => {
      const clientData = allDates.map((date) => {
        const dayData = client.dates.find((d) => d.date === date);
        return dayData ? Number(dayData.draftingHours) : 0;
      });
      hotData.push([client.clientName, ...clientData]);
    });

    hotData.push([
      "Total Drafting Hours (Development)",
      ...allDates.map((date) => {
        const match = devTotalCalculationData.find(
          (item) => moment(item.date).format("YYYY-MM-DD") === date,
        );
        return match ? match.totalDraftingHours : "0";
      }),
    ]);

    hotData.push(Array(formattedHeaderDates.length + 1).fill("")); // Gap

    // Training Task Data
    trainData?.ClientHoursByDate?.forEach((client) => {
      const clientData = allDates.map((date) => {
        const dayData = client.dates.find((d) => d.date === date);
        return dayData ? Number(dayData.draftingHours) : 0;
      });
      hotData.push([client.clientName, ...clientData]);
    });

    hotData.push([
      "Total Drafting Hours (Training)",
      ...allDates.map((date) => {
        const match = trainTotalCalculationData.find(
          (item) => moment(item.date).format("YYYY-MM-DD") === date,
        );
        return match ? match.totalDraftingHours : "0";
      }),
    ]);

    return hotData;
  };

  return (
    <>
      {loading ? (
        <div className="flex justify-center items-center">
          <ExcelLoading />
        </div>
      ) : (
        <div className="flex flex-col gap-4" style={{ fontSize: "10px" }}>
          <div className=" overflow-hidden">

            <HotTable
              data={prepareMergedData()}
              rowHeaders={false}
              fixedColumnsStart={1}
              colHeaders={false}
              width="100%"
              height="auto"
              licenseKey="non-commercial-and-evaluation"
              readOnly={true}
              className="custom-hottable htCenter htMiddle"
              cells={(row, col) => {
                const cellProperties = {};

                const departmentRowsCount =
                  data?.departmentHoursByDate?.length || 0;
                const liveDraftingRowIndex = departmentRowsCount + 1;
                const liveQcRowIndex = departmentRowsCount + 2;
                const gapRowIndex = liveQcRowIndex + 1;

                const clientRowsStartIndex = gapRowIndex + 1;
                const clientRowsCount = devdata?.ClientHoursByDate?.length || 0;
                const devDraftingRowIndex =
                  clientRowsStartIndex + clientRowsCount;
                const gapRowIndex2 = devDraftingRowIndex + 1;

                const trainClientRowsStartIndex = gapRowIndex2 + 1;
                const trainClientRowsCount =
                  trainData?.ClientHoursByDate?.length || 0;
                const trainDraftingRowIndex =
                  trainClientRowsStartIndex + trainClientRowsCount;

                // Live Section Color (Blue)
                if (row >= 1 && row <= liveQcRowIndex) {
                  cellProperties.renderer = (instance, td) => {
                    td.style.background = "#e3f2fd"; // Light blue
                    td.innerText = instance.getDataAtCell(row, col);
                  };
                }

                // Development Section Color (Green)
                else if (
                  row >= clientRowsStartIndex &&
                  row <= devDraftingRowIndex
                ) {
                  cellProperties.renderer = (instance, td) => {
                    td.style.background = "#e8f5e9"; // Light green
                    td.innerText = instance.getDataAtCell(row, col);
                  };
                }

                // Training Section Color (Pink)
                else if (
                  row >= trainClientRowsStartIndex &&
                  row <= trainDraftingRowIndex
                ) {
                  cellProperties.renderer = (instance, td) => {
                    td.style.background = "#fce4ec"; // Light pink
                    td.innerText = instance.getDataAtCell(row, col);
                  };
                }

                // Gap Rows (White)
                else if (row === gapRowIndex || row === gapRowIndex2) {
                  cellProperties.renderer = (instance, td) => {
                    td.style.background = "#ffffff";
                    td.innerText = instance.getDataAtCell(row, col);
                  };
                }

                return cellProperties;
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}

export default CalculationModule;
